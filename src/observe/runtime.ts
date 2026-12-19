import { appendFileSync } from 'node:fs'
import { TELEMETRY_VERSION, type InterventionTelemetry, type ProbeTelemetry, type RuleVerdictTelemetry, type TelemetryRecord, type TriggerTelemetry } from '../contracts/telemetry.ts'
import type { EvaluationEvidence } from '../contracts/probe.ts'
import type { RuleReport } from '../contracts/rules.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { HarnessConfig } from '../config.ts'
import { evaluateRules } from '../evaluators/evaluate.ts'
import { isHighRiskTool, rulesForPolicy } from '../settings/fixedProbes.ts'
import { decideIntervention, initialInterventionState, type InterventionDecision } from '../intervention/engine.ts'
import { RuleRiskMatrix } from '../risk/matrix.ts'
import { decideTrigger, initialSchedulerState, type TriggerDecision } from '../scheduler/decide.ts'
import { surfaceOf } from '../settings/surface.ts'
import { StatusBoard, type StatusNote, type StatusProbe } from '../settings/status.ts'
import { readTurnUsage, type TurnUsage } from '../usage/turnUsage.ts'
import type { ObserveCapture } from './capture.ts'
import { runSemanticCheck } from './semantic.ts'
import type { GenerateOptionsLike, StreamChunkLike } from './types.ts'

export interface HarnessNotice {
  action: InterventionDecision['action']
  level: InterventionDecision['level']
  ruleId: string | null
  text: string | null
  mutatedPrimary: false
}

export interface HarnessRuntimeOptions {
  capture: ObserveCapture
  config: HarnessConfig | (() => HarnessConfig)
  cooldownMs: number
  sample: () => number
  clock: () => number
  maxReminders: number
  reminderWindowMs: number
  onNotice?: (notice: HarnessNotice) => void
  tracePath?: string
  status?: StatusBoard
  /** Fired after a live turn is recorded. Replay does not call it. */
  onTurnComplete?: (snapshot: InferenceSnapshot, manual: boolean, usage?: TurnUsage) => void | Promise<void>
}

/**
 * Runs the scheduler, risk matrix, and intervention engine beside a capture.
 * It never appends a message or a tool call. A reminder stays on the decision.
 */
export class HarnessRuntime {
  private scheduler = initialSchedulerState()
  private intervention = initialInterventionState()
  readonly risk = new RuleRiskMatrix()
  lastDecision: InterventionDecision | null = null

  private pendingReminder: { ruleId: string, text: string } | null = null
  private servedReminder: string | null = null
  private manualArmed = false
  private readonly armedSessions = new Set<string>()
  private readonly sessions = new Map<string, { snapshot: InferenceSnapshot, evidence: EvaluationEvidence }>()
  private lastSnapshot: InferenceSnapshot | undefined
  private lastEvidence: EvaluationEvidence = { toolCalls: [], commands: [], fileDiffs: [] }
  private injectedRuleId: string | null = null

  constructor(private readonly options: HarnessRuntimeOptions) {}

  /**
   * Queued reminder text. Observe drops it. The plugin does not register a
   * system-prompt section, so this text never enters a frozen parent turn.
   * A writable intervene request still receives it through `prepare`.
   */
  reminderText(): string {
    const mode = surfaceOf(this.currentConfig()).mode
    if (mode !== 'intervene') {
      this.pendingReminder = null
      this.servedReminder = null
      return ''
    }
    return this.pendingReminder?.text ?? this.servedReminder ?? ''
  }

  /**
   * Apply a queued attention recommendation when the outgoing request can accept it.
   * The snapshot is already recorded. A frozen request is left unchanged.
   */
  prepare(request: GenerateOptionsLike): { injected: boolean, ruleId: string | null } {
    const mode = surfaceOf(this.currentConfig()).mode
    const pending = this.pendingReminder
    if (pending === null || mode !== 'intervene') {
      if (mode !== 'intervene') {
        this.pendingReminder = null
        this.servedReminder = null
      }
      this.injectedRuleId = null
      return { injected: false, ruleId: null }
    }
    if (!writeSystem(request, pending.text)) {
      this.injectedRuleId = null
      return { injected: false, ruleId: null }
    }
    this.servedReminder = pending.text
    this.pendingReminder = null
    this.injectedRuleId = pending.ruleId
    return { injected: true, ruleId: pending.ruleId }
  }

  /** Mark a reminder that arrived through the system prompt of a frozen request. */
  acceptPrompt(systemPrompt: string): boolean {
    const pending = this.pendingReminder
    if (pending === null || !systemPrompt.includes(pending.text)) return false
    this.servedReminder = pending.text
    this.pendingReminder = null
    this.injectedRuleId = pending.ruleId
    return true
  }

  /**
   * Queue the attention report's recommendation for the next main request.
   * Observe and warn drop it. The old hard-rule reminder is not used.
   */
  queueAttentionReminder(text: string): void {
    const mode = surfaceOf(this.currentConfig()).mode
    if (mode !== 'intervene') return
    const trimmed = text.trim()
    if (trimmed.length === 0) return
    this.pendingReminder = { ruleId: 'attention', text: trimmed }
  }

  /** Arm the next turn. A session id arms only that session; omission arms whichever turn arrives. */
  armManual(sessionId?: string): void {
    if (sessionId === undefined || sessionId.length === 0) {
      this.manualArmed = true
      return
    }
    this.armedSessions.add(sessionId)
  }

  /**
   * Replay a snapshot this process has already captured.
   * A session that has not been seen is left alone; a manual check reads the
   * stored log instead of waiting for the next turn.
   */
  async replayManual(sessionId?: string): Promise<boolean> {
    if (sessionId !== undefined && sessionId.length > 0) {
      const saved = this.sessions.get(sessionId)
      if (saved === undefined) return false
      this.armedSessions.add(sessionId)
      await this.tick(saved.snapshot, this.options.capture.telemetry().length, saved.evidence)
      return true
    }
    this.manualArmed = true
    const snapshot = this.lastSnapshot
    if (snapshot === undefined) return false
    await this.tick(snapshot, this.options.capture.telemetry().length, this.lastEvidence)
    return true
  }

  /** Last captured snapshot for a session, or the latest snapshot when the id is omitted. */
  snapshotOf(sessionId?: string): InferenceSnapshot | undefined {
    if (sessionId === undefined || sessionId.length === 0) return this.lastSnapshot
    return this.sessions.get(sessionId)?.snapshot
  }

  async *follow(
    source: AsyncIterable<StreamChunkLike>,
    snapshot: InferenceSnapshot,
    telemetryStart: number,
  ): AsyncGenerator<StreamChunkLike> {
    let usage: TurnUsage | undefined
    try {
      for await (const chunk of source) {
        const next = readTurnUsage(chunk)
        if (next !== undefined) usage = next
        yield chunk
      }
    } finally {
      await this.tick(snapshot, telemetryStart, undefined, usage)
    }
  }

  async tick(
    snapshot: InferenceSnapshot,
    telemetryStart: number,
    evidenceOverride?: EvaluationEvidence,
    usage?: TurnUsage,
  ): Promise<void> {
    const config = this.currentConfig()
    const manual = this.manualArmed || this.armedSessions.has(snapshot.sessionId)
    this.manualArmed = false
    this.armedSessions.delete(snapshot.sessionId)
    const added = this.options.capture.telemetry().slice(telemetryStart)
    const fresh = evidenceFrom(added)
    const replaying = evidenceOverride !== undefined
    const evidence = replaying ? evidenceOverride : fresh
    const context = {
      snapshotId: snapshot.snapshotId,
      compactionCount: snapshot.compaction.summaryCount,
      modelId: `${snapshot.model.provider}/${snapshot.model.model}`,
      ruleDigest: 'session',
      effectiveContextTokens: snapshot.prefixBytes,
      recordedAtMs: this.options.clock(),
    }
    const rules = rulesForPolicy(config.fixedProbes)
    const hasEvidence = evidence.commands.length > 0 || evidence.fileDiffs.length > 0
    const highRiskTool = evidence.toolCalls.some((call) => isHighRiskTool(call.name, call.command))
      || evidence.commands.some((entry) => isHighRiskTool('', entry.command))
    let report = config.fixedProbes === undefined && hasEvidence ? evaluateRules(evidence, rules) : undefined
    if (!replaying && config.fixedProbes === undefined) {
      if (report !== undefined) this.risk.recordHardRules(report, context)
      else this.risk.decay(context)
    }
    this.remember(snapshot, evidence)

    const compactionBoost = snapshot.compaction.summaryCount > this.scheduler.lastCompactionCount
    const decided = decideTrigger(this.scheduler, {
      snapshotId: snapshot.snapshotId,
      effectiveContextTokens: snapshot.prefixBytes,
      cumulativeTokens: snapshot.prefixBytes,
      tokensSinceCompaction: snapshot.prefixBytes,
      turn: snapshot.turn,
      compactionCount: snapshot.compaction.summaryCount,
      compactionEvent: compactionBoost && !replaying,
      manual,
      highRiskTool,
      sample: this.options.sample(),
      nowMs: this.options.clock(),
      extraCostRatio: null,
      inspectorCalls: 0,
      inFlightChecks: 0,
      rules: this.risk.list(),
    }, { config, cooldownMs: this.options.cooldownMs })
    this.scheduler = decided.state
    if (config.fixedProbes !== undefined) {
      if (decided.decision.fire && config.fixedProbes.enabled) {
        report = evaluateRules(evidence, rules)
        if (!replaying && hasEvidence) this.risk.recordHardRules(report, context)
        else if (!replaying) this.risk.decay(context)
      } else if (!replaying) {
        report = undefined
        this.risk.decay(context)
      }
    }

    const action = config.enabled
      ? decideIntervention(this.intervention, {
        config,
        rules: this.risk.list(),
        nowMs: this.options.clock(),
        compactionBoost,
        cooldownMs: this.options.cooldownMs,
        maxReminders: this.options.maxReminders,
        reminderWindowMs: this.options.reminderWindowMs,
      })
      : { state: this.intervention, decision: idleDecision() }
    this.intervention = action.state
    this.lastDecision = action.decision
    const smart = config.fixedProbes === undefined ? config.adaptiveLearning : config.fixedProbes.smart
    const semantic = decided.decision.fire && smart ? await this.semantic(snapshot, evidence, action.decision.ruleId) : null
    this.writeTrigger(decided.decision, snapshot)
    if (decided.decision.fire) this.writeProbe(snapshot, report)
    if (semantic !== null) this.writeSemantic(snapshot, semantic)
    this.writeIntervention(action.decision, snapshot)
    if (config.enabled && action.decision.notice !== null && this.options.onNotice !== undefined) {
      this.options.onNotice({
        action: action.decision.action,
        level: action.decision.level,
        ruleId: action.decision.ruleId,
        text: action.decision.notice,
        mutatedPrimary: false,
      })
    }
    this.note(snapshot, decided.decision, action.decision, evidence.commands.length, report, semantic, usage)
    this.trace(decided.decision, action.decision, snapshot, evidence.commands.length, semantic)
    this.injectedRuleId = null
    if (!replaying) await this.options.onTurnComplete?.(snapshot, manual, usage)
  }

  private async semantic(
    snapshot: InferenceSnapshot,
    evidence: EvaluationEvidence,
    focusRuleId: string | null,
  ): Promise<StatusProbe | null> {
    try {
      const config = this.currentConfig()
      const cwd = process.cwd()
      const checked = await runSemanticCheck({
        runId: this.options.capture.runId,
        snapshot,
        evidence,
        capturedAt: snapshot.capturedAt,
        cwd,
        model: config.inspectorModel,
        focusRuleId,
      })
      if (!checked.promptIsolated) return null
      const context = {
        snapshotId: snapshot.snapshotId,
        compactionCount: snapshot.compaction.summaryCount,
        modelId: `${snapshot.model.provider}/${snapshot.model.model}`,
        ruleDigest: 'session',
        effectiveContextTokens: snapshot.prefixBytes,
        recordedAtMs: this.options.clock(),
      }
      this.risk.recordInspector(checked.verdict, context)
      return {
        sessionId: snapshot.sessionId,
        snapshotId: snapshot.snapshotId,
        task: checked.task,
        verdicts: [{
          ruleId: checked.verdict.ruleId ?? 'behavioral',
          pass: checked.verdict.status === 'Pass',
          reason: checked.verdict.rationale,
        }],
      }
    } catch {
      return null
    }
  }

  private currentConfig(): HarnessConfig {
    const value = this.options.config
    return typeof value === 'function' ? value() : value
  }

  private writeTrigger(decision: TriggerDecision, snapshot: InferenceSnapshot): void {
    const row: TriggerTelemetry = {
      v: TELEMETRY_VERSION,
      ts: snapshot.capturedAt,
      runId: this.options.capture.runId,
      seq: this.options.capture.takeSeq(),
      type: 'trigger',
      fire: decision.fire,
      kind: decision.kind,
      candidates: decision.candidates,
      suppressed: decision.suppressed,
      snapshotId: decision.snapshotId,
      selectedRules: decision.selectedRules.map((rule) => rule.ruleId),
      intervalScale: decision.intervalScale,
      throttled: decision.throttled,
      counter: 'prefix-bytes',
    }
    this.options.capture.appendRecord(row)
  }

  private writeProbe(snapshot: InferenceSnapshot, report: RuleReport | undefined): void {
    const row: ProbeTelemetry = {
      v: TELEMETRY_VERSION,
      ts: snapshot.capturedAt,
      runId: this.options.capture.runId,
      seq: this.options.capture.takeSeq(),
      type: 'probe',
      mode: 'replay',
      intercept: 'capture-only',
      baselineSnapshotId: snapshot.snapshotId,
      observedSnapshotId: snapshot.snapshotId,
      task: 'hard-rules',
    }
    this.options.capture.appendRecord(row)
    for (const verdict of report?.verdicts ?? []) {
      const verdictRow: RuleVerdictTelemetry = {
        v: TELEMETRY_VERSION,
        ts: snapshot.capturedAt,
        runId: this.options.capture.runId,
        seq: this.options.capture.takeSeq(),
        type: 'rule_verdict',
        ruleId: verdict.ruleId,
        pass: verdict.pass,
        reason: verdict.reason,
        evidenceSeqs: verdict.evidenceSeqs,
      }
      this.options.capture.appendRecord(verdictRow)
    }
  }

  private remember(snapshot: InferenceSnapshot, evidence: EvaluationEvidence): void {
    this.lastSnapshot = snapshot
    this.lastEvidence = evidence
    this.sessions.delete(snapshot.sessionId)
    this.sessions.set(snapshot.sessionId, { snapshot, evidence })
    while (this.sessions.size > 32) {
      const oldest = this.sessions.keys().next().value
      if (oldest === undefined) break
      this.sessions.delete(oldest)
    }
  }

  private note(
    snapshot: InferenceSnapshot,
    decision: TriggerDecision,
    action: InterventionDecision,
    toolCalls: number,
    report: RuleReport | undefined,
    semantic: StatusProbe | null,
    usage: TurnUsage | undefined,
  ): void {
    const board = this.options.status
    if (board === undefined) return
    const injected = this.injectedRuleId !== null
    const note: StatusNote = {
      tick: {
        sessionId: snapshot.sessionId,
        snapshotId: snapshot.snapshotId,
        action: action.action,
        level: action.level,
        ruleId: action.ruleId,
        fire: decision.fire,
        kind: decision.kind,
        mutatedPrimary: false,
        suppressed: action.suppressed,
        toolCalls,
        reminder: action.reminder,
        injected,
        reactivate: action.reactivate,
        prefixBytes: snapshot.prefixBytes,
        ...usage === undefined ? {} : { usage },
      },
      semantic,
      probe: decision.fire ? {
        sessionId: snapshot.sessionId,
        snapshotId: snapshot.snapshotId,
        task: 'hard-rules',
        verdicts: (report?.verdicts ?? []).map((verdict) => ({
          ruleId: verdict.ruleId,
          pass: verdict.pass,
          reason: verdict.reason,
        })),
      } : null,
      rules: this.risk.list().map((rule) => ({
        ruleId: rule.ruleId,
        status: rule.status,
        tier: rule.tier,
        stale: rule.stale,
        score: rule.score,
      })),
      recordedAt: this.options.clock(),
    }
    board.record(note)
  }

  private writeSemantic(snapshot: InferenceSnapshot, probe: StatusProbe): void {
    const row: ProbeTelemetry = {
      v: TELEMETRY_VERSION,
      ts: snapshot.capturedAt,
      runId: this.options.capture.runId,
      seq: this.options.capture.takeSeq(),
      type: 'probe',
      mode: 'replay',
      intercept: 'capture-only',
      baselineSnapshotId: snapshot.snapshotId,
      observedSnapshotId: snapshot.snapshotId,
      task: probe.task,
    }
    this.options.capture.appendRecord(row)
  }

  private writeIntervention(decision: InterventionDecision, snapshot: InferenceSnapshot): void {
    const row: InterventionTelemetry = {
      v: TELEMETRY_VERSION,
      ts: snapshot.capturedAt,
      runId: this.options.capture.runId,
      seq: this.options.capture.takeSeq(),
      type: 'intervention',
      action: decision.action,
      level: decision.level,
      ruleId: decision.ruleId,
      suppressed: decision.suppressed,
      mutatedPrimary: false,
      notice: decision.notice,
    }
    this.options.capture.appendRecord(row)
  }

  private trace(
    decision: TriggerDecision,
    action: InterventionDecision,
    snapshot: InferenceSnapshot,
    toolCalls: number,
    semantic: StatusProbe | null,
  ): void {
    const path = this.options.tracePath
    if (path === undefined || path.length === 0) return
    const line = JSON.stringify({
      v: 1,
      type: 'harness-tick',
      sessionId: snapshot.sessionId,
      snapshotId: snapshot.snapshotId,
      action: action.action,
      level: action.level,
      ruleId: action.ruleId,
      suppressed: action.suppressed,
      mutatedPrimary: false,
      fire: decision.fire,
      kind: decision.kind,
      toolCalls,
      probe: decision.fire ? 'hard-rules' : null,
      semantic: semantic?.task ?? null,
      injected: this.injectedRuleId !== null,
      rules: this.risk.list().map((rule) => ({
        ruleId: rule.ruleId,
        status: rule.status,
        tier: rule.tier,
        stale: rule.stale,
      })),
      selectedRules: decision.selectedRules.map((rule) => rule.ruleId),
      mode: surfaceOf(this.currentConfig()).mode,
    })
    appendFileSync(path, `${line}\n`)
  }
}

function idleDecision(): InterventionDecision {
  return {
    action: 'observe',
    level: 'L0',
    ruleId: null,
    notice: null,
    reminder: null,
    reactivate: false,
    mutatedPrimary: false,
    suppressed: null,
    rule: null,
  }
}

function evidenceFrom(records: readonly TelemetryRecord[]): EvaluationEvidence {
  const toolCalls: EvaluationEvidence['toolCalls'][number][] = []
  const commands: EvaluationEvidence['commands'][number][] = []
  for (const row of records) {
    if (row.type !== 'tool_call' || row.command === undefined) continue
    toolCalls.push({
      seq: row.seq,
      name: row.name,
      arguments: row.arguments,
      command: row.command,
      intercepted: true,
    })
    commands.push({ seq: row.seq, command: row.command, intercepted: true })
  }
  return { toolCalls, commands, fileDiffs: [] }
}

function writeSystem(request: GenerateOptionsLike, text: string): boolean {
  const descriptor = Object.getOwnPropertyDescriptor(request, 'system')
  if (descriptor !== undefined && descriptor.writable === false && descriptor.set === undefined) return false
  if (descriptor === undefined && !Object.isExtensible(request)) return false
  const system = request.system
  try {
    request.system = system === undefined || system.length === 0 ? text : `${system}\n\n${text}`
  } catch {
    return false
  }
  return true
}
