import { randomUUID } from 'node:crypto'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import { normalizeRetention } from '../session/lifecycle.ts'
import type { ProbeForkRequest, ProbeSession } from '../session/probe.ts'
import { OwnedSessionLedger, isHarnessSessionId } from '../session/owned.ts'
import { SessionRegistry } from '../session/registry.ts'
import type { TurnUsage } from '../usage/turnUsage.ts'
import { metricsFrom, overCostCap } from './cost.ts'
import { crossedSizeNode } from './nodes.ts'
import { branchRequest, DetectionError, readModelText, runDetection } from './run.ts'
import { splitRoute } from './settings.ts'
import { manualProbeCut } from './storedContext.ts'
import type { ProbeCutKind } from '../session/cuts.ts'
import type { ReportStore } from './store.ts'
import type { DetectionReport, DetectionSettings } from './types.ts'

const BRANCH_TOKENS = 1024
const INSPECTOR_TOKENS = 1536

interface AgentLike {
  id?: string
  followup(message: unknown): void
  whenIdle(): Promise<void>
  cancel(cause: { kind: 'hook', reason: string }): void
  session?: { deriveMessages?: () => readonly { role?: string, content?: unknown }[] }
}

interface AgentHandleLike {
  agent: AgentLike
  dispose(): Promise<void>
}

export interface LivePorts {
  cwdFor(sessionId: string): string | undefined
  createAgent(input: {
    sessionId: string
    parentSessionId: string
    cwd: string
    provider: string
    model: string
    maxTokens: number
    reasoningEffort?: string
  }): Promise<AgentHandleLike>
  /** Hidden probe fork. When omitted, a branch replays the frozen snapshot through `stream`. */
  forkSession?(request: ProbeForkRequest): Promise<ProbeSession>
  /** Stored session log for a manual check this process has not streamed. */
  loadStored?(sessionId: string): Promise<{ snapshot: InferenceSnapshot, contextTokens: number } | undefined>
  /**
   * Context limit of the model already on this turn.
   * Undefined means the limit could not be read.
   */
  contextWindow?(provider: string, model: string): Promise<number | undefined>
  stream(request: object): AsyncIterable<{ type?: unknown, text?: unknown, usage?: unknown }>
  listModels(): Promise<string[]>
}

/**
 * Runs a report when the host services are bound.
 * Internal model calls are marked so the observe listener does not start another check.
 */
export class LiveDetection {
  private ports: LivePorts | undefined
  private readonly internal = new WeakSet<object>()
  private readonly registry = new SessionRegistry()
  private readonly inspectors = new Map<string, AgentLike>()
  private readonly probeAgents = new Map<string, AgentLike>()
  private readonly hiddenInspectors = new Set<string>()
  private readonly hiddenProbes = new Set<string>()
  private readonly probeUsage = new Map<string, TurnUsage[]>()
  private branchUsage: TurnUsage[] = []
  private inspectorUsage: TurnUsage[] = []
  private lastInspectorId = ''
  private lastProbeIds: string[] = []
  private busy = false

  constructor(
    private readonly store: ReportStore,
    private readonly settings: () => DetectionSettings,
    private readonly now: () => string,
    private readonly clock: () => number,
    private readonly ledger: OwnedSessionLedger = new OwnedSessionLedger(undefined),
    private readonly language: () => string = () => 'en',
  ) {}

  bind(ports: LivePorts): void {
    this.ports = ports
  }

  ready(): boolean {
    return this.ports !== undefined
  }

  claims(request: object): boolean {
    return this.internal.has(request)
  }

  claimHidden(kind: 'inspector' | 'probe', sessionId: string): void {
    if (kind === 'inspector') this.hiddenInspectors.add(sessionId)
    else this.hiddenProbes.add(sessionId)
    this.ledger.claim(sessionId)
  }

  /**
   * Inspector and probe sessions never enter the parent capture path.
   * The id prefix and the ledger survive a restart. The sets cover this process.
   */
  isInternalSession(sessionId: string | undefined): boolean {
    if (sessionId === undefined) return false
    return isHarnessSessionId(sessionId)
      || this.ledger.has(sessionId)
      || this.hiddenInspectors.has(sessionId)
      || this.hiddenProbes.has(sessionId)
  }

  isInspector(sessionId: string | undefined): boolean {
    return this.isInternalSession(sessionId)
  }

  noteHiddenUsage(sessionId: string | undefined, usage: TurnUsage): void {
    if (sessionId === undefined) return
    if (this.hiddenInspectors.has(sessionId)) {
      this.inspectorUsage.push(usage)
      return
    }
    const rows = this.probeUsage.get(sessionId) ?? []
    rows.push(usage)
    this.probeUsage.set(sessionId, rows)
  }

  takeProbeUsage(sessionId: string): TurnUsage | undefined {
    return this.probeUsage.get(sessionId)?.at(-1)
  }

  trackProbe(sessionId: string, agent: AgentLike): void {
    this.probeAgents.set(sessionId, agent)
  }

  cancelInspector(sessionId: string): void {
    const agent = this.inspectors.get(sessionId) ?? this.probeAgents.get(sessionId)
    if (agent === undefined) return
    try {
      agent.cancel({ kind: 'hook', reason: 'detection session answers in text and does not run tools' })
    } catch {
      // The turn may already be idle.
    }
  }

  async listModels(): Promise<string[]> {
    if (this.ports === undefined) return []
    try {
      return await this.ports.listModels()
    } catch {
      return []
    }
  }

  /**
   * Start the inspector and probe branches on this call.
   * A missing in-memory snapshot is read from the stored session log.
   * This does not arm a later turn.
   * Spent extra-cost cap and probe budget do not stop this call.
   * A disabled plugin, or a session with no stored turn, does.
   */
  async runManual(sessionId: string | undefined, known: InferenceSnapshot | undefined): Promise<DetectionReport> {
    if (!this.settings().enabled) throw new DetectionError('inspector')
    if (this.isInternalSession(sessionId) || this.isInternalSession(known?.sessionId)) throw new DetectionError('inspector')
    if (known !== undefined) return this.run(known, 'manual')
    if (sessionId === undefined || sessionId.length === 0 || this.ports?.loadStored === undefined) {
      throw new DetectionError('context')
    }
    const loaded = await this.ports.loadStored(sessionId)
    if (loaded === undefined) throw new DetectionError('context')
    return this.run(loaded.snapshot, 'manual', loaded.contextTokens)
  }

  async run(snapshot: InferenceSnapshot, triggerNode: string, contextTokens?: number): Promise<DetectionReport> {
    if (this.isInternalSession(snapshot.sessionId)) throw new DetectionError('inspector')
    if (this.ports === undefined) throw new DetectionError('inspector')
    if (this.busy) throw new DetectionError('inspector')
    const settings = this.settings()
    this.busy = true
    try {
      const report = await this.execute(snapshot, triggerNode, settings, contextTokens)
      this.store.append(report)
      this.store.markNode(snapshot.sessionId, triggerNode)
      return report
    } finally {
      this.busy = false
    }
  }

  /**
   * Automatic checks. A new compaction summary is applied before the extra-cost
   * cap. Compaction shrinks the prefix, so earlier checks can already be over
   * the cap, and that summary still writes one report. Size checks stay behind
   * the cap. Manual checks call {@link run} even when the cap is spent.
   */
  async runAutomatic(snapshot: InferenceSnapshot): Promise<void> {
    if (this.isInternalSession(snapshot.sessionId)) return
    if (this.ports === undefined || this.busy) return
    const settings = this.settings()
    if (!settings.enabled) return
    if (settings.detectCompaction && this.store.compactionEdge(snapshot.sessionId, snapshot.compaction.summaryCount)) {
      await this.run(snapshot, 'compaction')
      return
    }
    if (overCostCap(this.store.spentExtraTokens(snapshot.sessionId), snapshot.prefixBytes, settings.extraCostCap)) return
    const contextWindow = await this.contextLimit(snapshot.model.provider, snapshot.model.model)
    const token = crossedSizeNode(
      snapshot.prefixBytes,
      settings.tokenNodes,
      contextWindow,
      this.store.firedNodes(snapshot.sessionId),
    )
    if (token !== undefined) await this.run(snapshot, token)
  }

  /** The active model's context limit. A failure leaves the 1M fallback in charge. */
  private async contextLimit(provider: string, model: string): Promise<number | undefined> {
    if (this.ports?.contextWindow === undefined) return undefined
    try {
      const limit = await this.ports.contextWindow(provider, model)
      return typeof limit === 'number' && Number.isInteger(limit) && limit > 0 ? limit : undefined
    } catch {
      return undefined
    }
  }

  private async execute(
    snapshot: InferenceSnapshot,
    triggerNode: string,
    settings: DetectionSettings,
    contextTokens?: number,
  ): Promise<DetectionReport> {
    const ports = this.ports
    if (ports === undefined) throw new DetectionError('inspector')
    const cwd = ports.cwdFor(snapshot.sessionId)
    if (cwd === undefined) throw new DetectionError('workspace')
    const route = splitRoute(settings.inspectorModel, { provider: snapshot.model.provider, model: snapshot.model.model })
    this.branchUsage = []
    this.inspectorUsage = []
    const started = this.clock()
    this.lastInspectorId = ''
    this.lastProbeIds = []
    const retention = normalizeRetention(settings.retention)
    const report = await runDetection({
      snapshot,
      settings,
      triggerNode,
      reportNumber: this.store.nextNumber(),
      createdAt: this.now(),
      startedMs: started,
      clock: this.clock,
      keepInspector: retention === 'debug',
      language: this.language(),
      openInspector: () => this.openInspector(ports, snapshot.sessionId, cwd, route.provider, route.model, settings.inspectorReasoningEffort),
      answerBranch: (question) => this.answerBranch(
        ports,
        snapshot,
        cwd,
        question,
        retention,
        triggerNode === 'manual' ? manualProbeCut() : 'latest-completed',
      ),
    })
    report.metrics = metricsFrom({
      branch: this.branchUsage,
      inspector: this.inspectorUsage,
      latencyMs: this.clock() - started,
    })
    const released = retention !== 'debug'
    report.retention = retention
    report.released = released
    if (this.lastInspectorId.length > 0) report.inspectorSessionId = this.lastInspectorId
    if (this.lastProbeIds.length > 0) report.probeSessionIds = [...this.lastProbeIds]
    report.modelProvider = snapshot.model.provider
    report.modelName = snapshot.model.model
    if (snapshot.model.reasoningEffort !== undefined && snapshot.model.reasoningEffort.length > 0) {
      report.reasoningEffort = snapshot.model.reasoningEffort
    }
    report.contextTokens = contextTokens ?? Math.max(0, Math.round(snapshot.prefixBytes / 4))
    if (retention === 'research') {
      report.experiment = {
        retention: 'research',
        snapshotId: snapshot.snapshotId,
        inspectorSessionId: this.lastInspectorId,
        probeSessionIds: [...this.lastProbeIds],
        inspectorModel: settings.inspectorModel,
        inspectorReasoningEffort: settings.inspectorReasoningEffort,
        probeCount: settings.probeCount,
      }
    }
    this.registry.record({
      parentSessionId: snapshot.sessionId,
      inspectorSessionId: this.lastInspectorId,
      probeSessionIds: this.lastProbeIds,
      reportNumber: report.reportNumber,
      retention,
      released,
    })
    return report
  }

  private async openInspector(ports: LivePorts, parentSessionId: string, cwd: string, provider: string, model: string, reasoningEffort: string) {
    const sessionId = `harness-inspector-${randomUUID()}`
    this.claimHidden('inspector', sessionId)
    this.lastInspectorId = sessionId
    const handle = await ports.createAgent({
      sessionId,
      parentSessionId,
      cwd,
      provider,
      model,
      maxTokens: INSPECTOR_TOKENS,
      ...reasoningEffort.length === 0 ? {} : { reasoningEffort },
    })
    this.inspectors.set(sessionId, handle.agent)
    return {
      ask: async (prompt: string): Promise<string> => {
        handle.agent.followup({
          id: `harness-msg-${randomUUID()}`,
          role: 'user',
          content: [{ type: 'text', text: prompt }],
          source: { kind: 'user' },
        })
        await idle(handle.agent)
        return lastAssistantText(handle.agent)
      },
      dispose: async (): Promise<void> => {
        this.inspectors.delete(sessionId)
        await handle.dispose()
      },
    }
  }

  private async answerBranch(
    ports: LivePorts,
    snapshot: InferenceSnapshot,
    cwd: string,
    question: string,
    retention: DetectionSettings['retention'],
    cut: ProbeCutKind,
  ) {
    if (ports.forkSession !== undefined) {
      const childSessionId = `harness-probe-${randomUUID()}`
      this.claimHidden('probe', childSessionId)
      const started = this.clock()
      const effort = snapshot.model.reasoningEffort
      const probe = await ports.forkSession({
        parentSessionId: snapshot.sessionId,
        childSessionId,
        kind: cut,
        ...cwd.length === 0 ? {} : { cwd },
        provider: snapshot.model.provider,
        model: snapshot.model.model,
        maxTokens: BRANCH_TOKENS,
        ...effort === undefined || effort.length === 0 ? {} : { reasoningEffort: effort },
        answerIndex: this.lastProbeIds.length + 1,
      })
      try {
        const read = await probe.ask(question)
        if (read.usage !== undefined) this.branchUsage.push(read.usage)
        this.lastProbeIds.push(probe.sessionId)
        return { text: read.text, usage: read.usage ?? undefined, latencyMs: this.clock() - started }
      } finally {
        if (retention !== 'debug') {
          this.probeAgents.delete(probe.sessionId)
          await probe.dispose()
        }
      }
    }
    const request = branchRequest(snapshot, question, BRANCH_TOKENS)
    this.internal.add(request)
    const started = this.clock()
    const read = await readModelText(ports.stream(request))
    if (read.usage !== undefined) this.branchUsage.push(read.usage)
    return { text: read.text, usage: read.usage, latencyMs: this.clock() - started }
  }
}

async function idle(agent: AgentLike): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      agent.whenIdle(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          try {
            agent.cancel({ kind: 'hook', reason: 'detection session timed out' })
          } catch {
            // Already idle or already cancelled.
          }
          reject(new DetectionError('inspector'))
        }, 150_000)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function lastAssistantText(agent: AgentLike): string {
  const messages = agent.session?.deriveMessages?.() ?? []
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role !== 'assistant') continue
    const text = blockText(message.content).trim()
    if (text.length > 0) return text
  }
  return ''
}

function blockText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const block of content) {
    if (typeof block === 'object' && block !== null && (block as { type?: unknown }).type === 'text' && typeof (block as { text?: unknown }).text === 'string') {
      text += (block as { text: string }).text
    }
  }
  return text
}
