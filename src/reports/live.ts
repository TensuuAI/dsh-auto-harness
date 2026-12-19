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
import { readTurnUsage, type TurnUsage } from '../usage/turnUsage.ts'
import { compareBranchInput, type BranchInputComparison } from './branchInput.ts'
import { budgetStatus, metricsFrom, usageRatios, priceFromModelInfo, type ModelPrice, type PrimaryUsage } from './cost.ts'
import { evaluateNodes } from './nodes.ts'
import { branchRequest, DetectionError, readModelText, runDetection } from './run.ts'
import { splitRoute } from './settings.ts'
import { conversationPrefixBytes, manualProbeCut } from './storedContext.ts'
import { withDetection, type ReportStore } from './store.ts'
import { SNAPSHOT_TIMING_NOTE, type AutomaticStatus, type DetectionReport, type DetectionSettings } from './types.ts'

const BRANCH_TOKENS = 1024
const INSPECTOR_TOKENS = 1536

interface AgentLike {
  id?: string
  followup(message: unknown): void
  whenIdle(): Promise<void>
  cancel(cause: { kind: 'hook', reason: string }): void
  session?: {
    deriveMessages?: () => readonly { role?: string, content?: unknown }[]
    /** Last logged request envelope: the resolved call config after adapter defaults. */
    requestHeader?: () => {
      config?: { provider?: unknown, model?: unknown, reasoningEffort?: unknown }
    } | undefined
  }
}

interface AgentHandleLike {
  agent: AgentLike
  dispose(): Promise<void>
}

export interface LivePorts {
  primaryUsage?(sessionId: string): PrimaryUsage | undefined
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
  private readonly evaluating = new Set<string>()
  private readonly pending = new Map<string, AutomaticInput[]>()
  private readonly automatic = new Map<string, AutomaticStatus>()
  private readonly latest = new Map<string, Pick<InferenceSnapshot, 'turn' | 'step' | 'snapshotId'> & { cycle: number }>()
  private readonly retries = new Map<string, { cycle: number, node: string, count: number, after: number }>()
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
    if (known !== undefined) {
      const status = this.automatic.get(known.sessionId)
      const same = this.latest.get(known.sessionId)?.snapshotId === known.snapshotId && !this.pending.has(known.sessionId)
      return this.run(known, 'manual', same ? status?.contextTokens : undefined)
    }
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
    const attempt: CheckAttempt = { branchUsage: [], inspectorId: '', inspectorCalls: 0, branchCalls: 0, probeIds: [], branchInput: undefined }
    try {
      const report = await this.execute(snapshot, triggerNode, settings, attempt, contextTokens).catch(async error => {
        if (attempt.inspectorCalls || attempt.branchCalls) {
          const metrics = await this.checkMetrics(snapshot, settings, attempt, 0)
          this.store.recordFailure(snapshot.sessionId, metrics, this.hasUsage(attempt))
        }
        throw error
      })
      const complete = this.hasUsage(attempt)
      const primary = this.ports.primaryUsage?.(snapshot.sessionId)
      const detection = withDetection(this.store.detectionUsage(snapshot.sessionId), report.metrics, complete)
      report.metrics.extraUncachedTokenRatio = budgetStatus(primary, detection, settings.extraCostCap).ratio
      report.metrics.estimatedCostRatio = usageRatios(primary, detection).estimatedExtraCostRatio
      this.store.append(report, complete)
      this.onReport(report)
      return report
    } finally {
      try {
        await this.finishHold(snapshot.sessionId, retention)
      } finally {
        this.usageBySession.delete(attempt.inspectorId)
        for (const id of attempt.probeIds) this.usageBySession.delete(id)
        this.busySessions.delete(snapshot.sessionId)
        if (!this.evaluating.has(snapshot.sessionId) && this.pending.has(snapshot.sessionId)) {
          void this.drain(snapshot.sessionId).catch(() => undefined)
        }
      }
    }
  }

  automaticStatus(sessionId: string): AutomaticStatus | undefined {
    const status = this.automatic.get(sessionId)
    return status && { ...status, reason: this.busySessions.has(sessionId) ? 'busy' : status.reason }
  }

  async runAutomatic(snapshot: InferenceSnapshot, contextTokens?: number): Promise<void> {
    const { sessionId } = snapshot
    if (this.isInternalSession(sessionId) || !this.ports) return
    const tokens = contextTokens !== undefined && Number.isFinite(contextTokens) && contextTokens > 0
      ? Math.round(contextTokens) : Math.round(snapshot.prefixBytes / 4)
    const queue = this.pending.get(sessionId) ?? []
    const previous = queue.at(-1)
    const cycle = snapshot.compaction.summaryCount
    const last = this.latest.get(sessionId)
    if (last && (last.cycle > cycle || (last.cycle === cycle && (last.turn > snapshot.turn
      || (last.turn === snapshot.turn && last.step > snapshot.step))))) return
    this.latest.set(sessionId, { cycle, turn: snapshot.turn, step: snapshot.step, snapshotId: snapshot.snapshotId })
    if (previous?.snapshot.compaction.summaryCount === cycle) {
      previous.snapshot = snapshot
      previous.tokens = tokens
    } else queue.push({ snapshot, tokens, baseline: tokens })
    this.pending.set(sessionId, queue)
    if (!this.evaluating.has(sessionId) && !this.busySessions.has(sessionId)) await this.drain(sessionId)
  }

  private async drain(sessionId: string): Promise<void> {
    this.evaluating.add(sessionId)
    let failure: unknown
    try {
      const queue = this.pending.get(sessionId)
      while (queue?.length && !this.busySessions.has(sessionId)) {
        const input = queue.shift()!
        try {
          await this.evaluate(input)
        } catch (error) {
          failure = error
        }
      }
      if (!queue?.length) this.pending.delete(sessionId)
    } finally {
      this.evaluating.delete(sessionId)
    }
    if (failure !== undefined) throw failure
  }

  private async evaluate(input: AutomaticInput): Promise<void> {
    const { snapshot, tokens, baseline } = input
    const { sessionId, compaction: { summaryCount: cycle } } = snapshot
    const contextWindow = await this.contextLimit(snapshot.model.provider, snapshot.model.model)
    const settings = this.settings()
    const state = this.store.observeCycle(sessionId, cycle, baseline, settings.enabled && settings.detectCompaction)
    if (!state) return
    if (!state.pending && this.pending.get(sessionId)?.length) return
    const nodes = evaluateNodes(tokens, settings.tokenNodes, contextWindow, state.nodes, state.baseline)
    const status: AutomaticStatus = {
      cycle, contextWindow: contextWindow ?? null, contextTokens: tokens,
      nextNode: nodes.candidate ?? nodes.next, reason: nodes.reason,
    }
    this.automatic.set(sessionId, status)
    if (!settings.enabled) { status.reason = 'disabled'; return }
    if (!state.pending && tokens <= 0) { status.reason = 'context-unavailable'; return }
    const node = state.pending ? 'compaction' : nodes.candidate
    if (!node) return
    if (!state.pending) {
      const budget = budgetStatus(this.ports?.primaryUsage?.(sessionId), this.store.detectionUsage(sessionId), settings.extraCostCap)
      if (budget.state === 'reached') { status.reason = 'budget-reached'; return }
      if (budget.state === 'unknown') { status.reason = 'usage-unavailable'; return }
    }
    const retry = this.retries.get(sessionId)
    const prior = retry?.cycle === cycle && retry.node === node ? retry : undefined
    if (prior && this.clock() < prior.after) { status.reason = 'retry-pending'; return }
    if (this.busySessions.has(sessionId)) {
      const queue = this.pending.get(sessionId)
      if (queue && !queue.length) queue.push(input)
      return
    }
    try {
      await this.run(snapshot, node, tokens)
      this.retries.delete(sessionId)
      status.reason = 'fired'
      status.nextNode = state.pending ? status.nextNode : nodes.next
      if (state.pending && nodes.candidate && !this.pending.get(sessionId)?.length) this.pending.get(sessionId)?.push(input)
    } catch (error) {
      const count = (prior?.count ?? 0) + 1
      const backoff = count === 1 ? 0 : Math.min(60_000, 1000 * 2 ** (count - 2))
      this.retries.set(sessionId, { cycle, node, count, after: this.clock() + backoff })
      status.reason = 'retry-pending'
      throw error
    }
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

  private hasUsage(attempt: CheckAttempt): boolean {
    return (this.usageBySession.get(attempt.inspectorId)?.length ?? 0) >= attempt.inspectorCalls
      && attempt.branchUsage.length >= attempt.branchCalls
  }

  private async checkMetrics(snapshot: InferenceSnapshot, settings: DetectionSettings, attempt: CheckAttempt, latencyMs: number) {
    const branchPrice = await this.lookupPrice(snapshot.model.provider, snapshot.model.model)
    const route = splitRoute(settings.inspectorModel, { provider: snapshot.model.provider, model: snapshot.model.model })
    const inspectorPrice = route.provider === snapshot.model.provider && route.model === snapshot.model.model
      ? branchPrice : await this.lookupPrice(route.provider, route.model)
    return metricsFrom({
      branch: attempt.branchUsage,
      inspector: this.usageBySession.get(attempt.inspectorId) ?? [],
      latencyMs, branchPrice, inspectorPrice,
    })
  }

  private async execute(
    snapshot: InferenceSnapshot,
    triggerNode: string,
    settings: DetectionSettings,
    attempt: CheckAttempt,
    contextTokens?: number,
  ): Promise<DetectionReport> {
    const ports = this.ports
    if (ports === undefined) throw new DetectionError('inspector')
    const directory = sessionDirectory(ports.cwdFor(snapshot.sessionId))
    const route = splitRoute(settings.inspectorModel, { provider: snapshot.model.provider, model: snapshot.model.model })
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
    const lengthBytes = conversationPrefixBytes(snapshot, contextTokens)
    report.metrics = await this.checkMetrics(snapshot, settings, attempt, this.clock() - started)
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
    const inspectorModel = resolvedInspectorModel(this.inspectors.get(attempt.inspectorId), {
      provider: route.provider,
      model: route.model,
      reasoningEffort: settings.inspectorReasoningEffort,
    })
    report.inspectorModelProvider = inspectorModel.provider
    report.inspectorModelName = inspectorModel.model
    if (inspectorModel.reasoningEffort !== undefined) report.inspectorReasoningEffort = inspectorModel.reasoningEffort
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
        attempt.inspectorCalls++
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
      attempt.probeIds.push(probe.sessionId)
      attempt.branchCalls++
      try {
        read = await probe.ask(question)
      } catch (error) {
        attempt.branchUsage.push(...this.usageBySession.get(probe.sessionId) ?? [])
        if (error instanceof ProbeTurnError) throw new DetectionError('probe')
        throw error
      }
      const recorded = this.usageBySession.get(probe.sessionId)
      if (recorded?.length) attempt.branchUsage.push(...recorded)
      else if (read.usage !== undefined) attempt.branchUsage.push(read.usage)
      const text = read.text.trim()
      if (text.length === 0) throw new DetectionError('probe')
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
    attempt.branchCalls++
    const read = await readModelText(trackUsage(ports.stream(request), attempt))
    return {
      text: read.text,
      usage: read.usage,
      latencyMs: this.clock() - probeStarted,
      startedAt,
      startOffsetMs,
    }
  }
}

async function* trackUsage(source: ReturnType<LivePorts['stream']>, attempt: CheckAttempt) {
  let usage: TurnUsage | undefined
  try {
    for await (const chunk of source) {
      usage = readTurnUsage(chunk) ?? usage
      yield chunk
    }
  } finally {
    if (usage) attempt.branchUsage.push(usage)
  }
}

interface AutomaticInput {
  snapshot: InferenceSnapshot
  tokens: number
  baseline: number
}

interface CheckAttempt {
  branchUsage: TurnUsage[]
  branchCalls: number
  inspectorCalls: number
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

function resolvedInspectorModel(
  agent: AgentLike | undefined,
  requested: { provider: string, model: string, reasoningEffort: string },
): { provider: string, model: string, reasoningEffort?: string } {
  let config: { provider?: unknown, model?: unknown, reasoningEffort?: unknown } | undefined
  try {
    config = agent?.session?.requestHeader?.()?.config
  } catch {
    config = undefined
  }
  const provider = nonEmpty(config?.provider) ?? requested.provider
  const model = nonEmpty(config?.model) ?? requested.model
  const effort = config === undefined ? nonEmpty(requested.reasoningEffort) : nonEmpty(config.reasoningEffort)
  return { provider, model, ...effort === undefined ? {} : { reasoningEffort: effort } }
}

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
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
