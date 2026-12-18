import { randomUUID } from 'node:crypto'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import { normalizeRetention, releaseInternalAgents, type AgentHandle, type RetentionMode } from '../session/lifecycle.ts'
import { resolveProbeCut, type ProbeCutEvent } from '../session/cuts.ts'
import { ProbeTurnError } from '../session/forkHost.ts'
import type { InspectorSessionInput } from '../session/inspector.ts'
import { sessionDirectory } from '../session/origin.ts'
import type { ProbeForkRequest, ProbeSession } from '../session/probe.ts'
import { OwnedSessionLedger, isHarnessSessionId } from '../session/owned.ts'
import { SessionRegistry } from '../session/registry.ts'
import type { TurnUsage } from '../usage/turnUsage.ts'
import { compareBranchInput, type BranchInputComparison } from './branchInput.ts'
import { metricsFrom, overCostCap, priceFromModelInfo, type ModelPrice } from './cost.ts'
import { crossedSizeNode } from './nodes.ts'
import { branchRequest, DetectionError, readModelText, runDetection } from './run.ts'
import { splitRoute } from './settings.ts'
import { conversationPrefixBytes, manualProbeCut } from './storedContext.ts'
import type { ReportStore } from './store.ts'
import { SNAPSHOT_TIMING_NOTE, type DetectionReport, type DetectionSettings } from './types.ts'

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
  createAgent(input: InspectorSessionInput): Promise<AgentHandleLike>
  /** Hidden probe fork. When omitted, a branch replays the frozen snapshot through `stream`. */
  forkSession?(request: ProbeForkRequest): Promise<ProbeSession>
  /** Main-session log. Read once when a check starts so every probe shares one checkpoint. */
  readParentEvents?(sessionId: string): Promise<readonly ProbeCutEvent[]>
  /** Stored session log for a manual check this process has not streamed. */
  loadStored?(sessionId: string): Promise<{ snapshot: InferenceSnapshot, contextTokens: number } | undefined>
  /**
   * Context limit of the model already on this turn.
   * Undefined means the limit could not be read.
   */
  contextWindow?(provider: string, model: string): Promise<number | undefined>
  /**
   * List price for one route from `llm.resolveModelInfo`.
   * Missing means the caller has no model catalog; Flash still uses its published list, and other models stay unknown.
   */
  modelPrice?(provider: string, model: string): Promise<ModelPrice>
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
  private readonly usageBySession = new Map<string, TurnUsage[]>()
  private readonly busySessions = new Set<string>()
  /** Live agents for the check now running in a session. Released after the report is stored. */
  private readonly holds = new Map<string, AgentHandle[]>()

  constructor(
    private readonly store: ReportStore,
    private readonly settings: () => DetectionSettings,
    private readonly now: () => string,
    private readonly clock: () => number,
    private readonly ledger: OwnedSessionLedger = new OwnedSessionLedger(undefined),
    private readonly language: () => string = () => 'en',
    private readonly onReport: (report: DetectionReport) => void = () => undefined,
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
    const rows = this.usageBySession.get(sessionId) ?? []
    rows.push(usage)
    this.usageBySession.set(sessionId, rows)
  }

  takeProbeUsage(sessionId: string): TurnUsage | undefined {
    return this.usageBySession.get(sessionId)?.at(-1)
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
    const settings = this.settings()
    if (!settings.enabled) throw new DetectionError('inspector')
    if (!settings.detectManual) throw new DetectionError('manual')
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
    if (this.busySessions.has(snapshot.sessionId)) throw new DetectionError('inspector')
    const settings = this.settings()
    this.busySessions.add(snapshot.sessionId)
    const retention = normalizeRetention(settings.retention)
    try {
      const report = await this.execute(snapshot, triggerNode, settings, contextTokens)
      this.store.append(report)
      this.store.markNode(snapshot.sessionId, triggerNode)
      if (triggerNode === 'compaction') this.store.commitCompaction(snapshot.sessionId, snapshot.compaction.summaryCount)
      this.onReport(report)
      return report
    } finally {
      try {
        await this.finishHold(snapshot.sessionId, retention)
      } finally {
        this.busySessions.delete(snapshot.sessionId)
      }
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
    if (this.ports === undefined || this.busySessions.has(snapshot.sessionId)) return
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

  /** List price for a route. A missing catalog still labels Flash, and leaves every other model unknown. */
  private async lookupPrice(provider: string, model: string): Promise<ModelPrice> {
    if (this.ports?.modelPrice === undefined) return priceFromModelInfo(undefined, { provider, model })
    try {
      return await this.ports.modelPrice(provider, model)
    } catch {
      return priceFromModelInfo(undefined, { provider, model })
    }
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
    const directory = sessionDirectory(ports.cwdFor(snapshot.sessionId))
    const route = splitRoute(settings.inspectorModel, { provider: snapshot.model.provider, model: snapshot.model.model })
    const attempt: CheckAttempt = { branchUsage: [], inspectorId: '', probeIds: [], branchInput: undefined }
    const started = this.clock()
    const retention = normalizeRetention(settings.retention)
    const checkpointSeq = await this.freezeCheckpoint(ports, snapshot.sessionId, triggerNode)
    const report = await runDetection({
      snapshot,
      settings,
      triggerNode,
      reportNumber: this.store.reserveNumber(),
      createdAt: this.now(),
      startedMs: started,
      clock: this.clock,
      keepInspector: true,
      language: this.language(),
      openInspector: () => this.openInspector(ports, snapshot.sessionId, directory, route.provider, route.model, settings.inspectorReasoningEffort, attempt),
      answerBranch: (question) => this.answerBranch(
        ports,
        snapshot,
        directory,
        question,
        checkpointSeq,
        started,
        attempt,
      ),
    })
    if (checkpointSeq !== undefined) {
      report.checkpointSeq = checkpointSeq
      report.checkpointCut = { kind: 'exact', atSeq: checkpointSeq }
      report.snapshotTimingNote = SNAPSHOT_TIMING_NOTE
    }
    if (attempt.branchInput !== undefined) report.branchInput = attempt.branchInput
    const branchPrice = await this.lookupPrice(snapshot.model.provider, snapshot.model.model)
    const inspectorRoute = splitRoute(settings.inspectorModel, { provider: snapshot.model.provider, model: snapshot.model.model })
    const inspectorPrice = inspectorRoute.provider === snapshot.model.provider && inspectorRoute.model === snapshot.model.model
      ? branchPrice
      : await this.lookupPrice(inspectorRoute.provider, inspectorRoute.model)
    const lengthBytes = conversationPrefixBytes(snapshot, contextTokens)
    report.metrics = metricsFrom({
      branch: attempt.branchUsage,
      inspector: attempt.inspectorId.length === 0 ? [] : this.usageBySession.get(attempt.inspectorId) ?? [],
      latencyMs: this.clock() - started,
      prefixBytes: lengthBytes,
      branchPrice,
      inspectorPrice,
    })
    const released = retention !== 'debug'
    report.retention = retention
    report.released = released
    if (attempt.inspectorId.length > 0) report.inspectorSessionId = attempt.inspectorId
    if (attempt.probeIds.length > 0) report.probeSessionIds = [...attempt.probeIds]
    report.modelProvider = snapshot.model.provider
    report.modelName = snapshot.model.model
    if (snapshot.model.reasoningEffort !== undefined && snapshot.model.reasoningEffort.length > 0) {
      report.reasoningEffort = snapshot.model.reasoningEffort
    }
    report.contextTokens = Math.max(0, Math.round(lengthBytes / 4))
    if (retention === 'research') {
      report.experiment = {
        retention: 'research',
        snapshotId: snapshot.snapshotId,
        inspectorSessionId: attempt.inspectorId,
        probeSessionIds: [...attempt.probeIds],
        inspectorModel: settings.inspectorModel,
        inspectorReasoningEffort: settings.inspectorReasoningEffort,
        probeCount: settings.probeCount,
      }
    }
    this.registry.record({
      parentSessionId: snapshot.sessionId,
      inspectorSessionId: attempt.inspectorId,
      probeSessionIds: attempt.probeIds,
      reportNumber: report.reportNumber,
      retention,
      released,
    })
    return report
  }

  private async openInspector(
    ports: LivePorts,
    parentSessionId: string,
    directory: { cwd?: string },
    provider: string,
    model: string,
    reasoningEffort: string,
    attempt: CheckAttempt,
  ) {
    const sessionId = `harness-inspector-${randomUUID()}`
    this.claimHidden('inspector', sessionId)
    attempt.inspectorId = sessionId
    const handle = await ports.createAgent({
      sessionId,
      parentSessionId,
      ...directory,
      provider,
      model,
      maxTokens: INSPECTOR_TOKENS,
      ...reasoningEffort.length === 0 ? {} : { reasoningEffort },
    })
    this.inspectors.set(sessionId, handle.agent)
    this.holdAgent(parentSessionId, async () => {
      this.inspectors.delete(sessionId)
      await handle.dispose()
    })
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

  /**
   * One inclusive sequence for every probe in this check.
   * A hand check freezes the latest started point. Any other check freezes the
   * automatic cut. Later events in the main log do not move it.
   */
  private async freezeCheckpoint(ports: LivePorts, sessionId: string, triggerNode: string): Promise<number | undefined> {
    if (ports.forkSession === undefined) return undefined
    if (ports.readParentEvents === undefined) throw new DetectionError('context')
    let events: readonly ProbeCutEvent[]
    try {
      events = await ports.readParentEvents(sessionId)
    } catch {
      throw new DetectionError('context')
    }
    try {
      return resolveProbeCut(events, triggerNode === 'manual' ? manualProbeCut() : 'automatic')
    } catch {
      throw new DetectionError('context')
    }
  }

  /** Stop live agents after a stored report, or after a failed check. Debug keeps them. */
  private async finishHold(sessionId: string, retention: RetentionMode): Promise<void> {
    const agents = this.holds.get(sessionId)
    if (agents === undefined) return
    this.holds.delete(sessionId)
    if (retention === 'debug') return
    await releaseInternalAgents(retention, agents)
  }

  private holdAgent(sessionId: string, dispose: () => Promise<void>): void {
    const agents = this.holds.get(sessionId) ?? []
    agents.push({ dispose })
    this.holds.set(sessionId, agents)
  }

  private async answerBranch(
    ports: LivePorts,
    snapshot: InferenceSnapshot,
    directory: { cwd?: string },
    question: string,
    checkpointSeq: number | undefined,
    checkStarted: number,
    attempt: CheckAttempt,
  ) {
    const startedAt = this.now()
    const probeStarted = this.clock()
    const startOffsetMs = Math.max(0, probeStarted - checkStarted)
    if (ports.forkSession !== undefined) {
      if (checkpointSeq === undefined) throw new DetectionError('context')
      const childSessionId = `harness-probe-${randomUUID()}`
      this.claimHidden('probe', childSessionId)
      const effort = snapshot.model.reasoningEffort
      const probe = await ports.forkSession({
        parentSessionId: snapshot.sessionId,
        childSessionId,
        kind: 'exact',
        atSeq: checkpointSeq,
        ...directory,
        provider: snapshot.model.provider,
        model: snapshot.model.model,
        maxTokens: BRANCH_TOKENS,
        ...effort === undefined || effort.length === 0 ? {} : { reasoningEffort: effort },
        answerIndex: attempt.probeIds.length + 1,
      })
      this.holdAgent(snapshot.sessionId, async () => {
        this.probeAgents.delete(probe.sessionId)
        await probe.dispose()
      })
      if (attempt.branchInput === undefined && probe.branchInput !== undefined) {
        attempt.branchInput = compareBranchInput(
          { systemPrompt: snapshot.systemPrompt, tools: snapshot.tools },
          probe.branchInput,
          checkpointSeq,
        )
      }
      let read: Awaited<ReturnType<ProbeSession['ask']>>
      try {
        read = await probe.ask(question)
      } catch (error) {
        if (error instanceof ProbeTurnError) throw new DetectionError('probe')
        throw error
      }
      const text = read.text.trim()
      if (text.length === 0) throw new DetectionError('probe')
      if (read.usage !== undefined) attempt.branchUsage.push(read.usage)
      attempt.probeIds.push(probe.sessionId)
      return {
        text,
        usage: read.usage,
        latencyMs: this.clock() - probeStarted,
        startedAt,
        startOffsetMs,
        ...read.inheritedEventCount === undefined ? {} : { inheritedEventCount: read.inheritedEventCount },
      }
    }
    const request = branchRequest(snapshot, question, BRANCH_TOKENS)
    if (attempt.branchInput === undefined) {
      attempt.branchInput = compareBranchInput(
        { systemPrompt: snapshot.systemPrompt, tools: snapshot.tools },
        { systemPrompt: request.system ?? '', tools: [] },
        checkpointSeq,
      )
    }
    this.internal.add(request)
    const read = await readModelText(ports.stream(request))
    if (read.usage !== undefined) attempt.branchUsage.push(read.usage)
    return {
      text: read.text,
      usage: read.usage,
      latencyMs: this.clock() - probeStarted,
      startedAt,
      startOffsetMs,
    }
  }
}

interface CheckAttempt {
  branchUsage: TurnUsage[]
  inspectorId: string
  probeIds: string[]
  branchInput: BranchInputComparison | undefined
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
