import { appendFileSync } from 'node:fs'
import { TELEMETRY_VERSION, type InterventionTelemetry, type ProbeTelemetry, type RuleVerdictTelemetry, type TelemetryRecord, type TriggerTelemetry } from '../contracts/telemetry.ts'
import type { EvaluationEvidence } from '../contracts/probe.ts'
import type { RuleReport } from '../contracts/rules.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { HarnessConfig } from '../config.ts'
import { evaluateRules } from '../evaluators/evaluate.ts'
import { decideIntervention, initialInterventionState, type InterventionDecision } from '../intervention/engine.ts'
import { RuleRiskMatrix } from '../risk/matrix.ts'
import { decideTrigger, initialSchedulerState, type TriggerDecision } from '../scheduler/decide.ts'
import { surfaceOf } from '../settings/surface.ts'
import { StatusBoard, type StatusNote } from '../settings/status.ts'
import type { ObserveCapture } from './capture.ts'
import type { StreamChunkLike } from './types.ts'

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

  constructor(private readonly options: HarnessRuntimeOptions) {}

  async *follow(
    source: AsyncIterable<StreamChunkLike>,
    snapshot: InferenceSnapshot,
    telemetryStart: number,
  ): AsyncGenerator<StreamChunkLike> {
    try {
      yield* source
    } finally {
      this.tick(snapshot, telemetryStart)
    }
  }

  tick(snapshot: InferenceSnapshot, telemetryStart: number): void {
    const config = this.currentConfig()
    const added = this.options.capture.telemetry().slice(telemetryStart)
    const evidence = evidenceFrom(added)
    const context = {
      snapshotId: snapshot.snapshotId,
      compactionCount: snapshot.compaction.summaryCount,
      modelId: `${snapshot.model.provider}/${snapshot.model.model}`,
      ruleDigest: 'session',
      effectiveContextTokens: snapshot.prefixBytes,
      recordedAtMs: this.options.clock(),
    }
    const report = evidence.commands.length > 0 ? evaluateRules(evidence) : undefined
    if (report !== undefined) this.risk.recordHardRules(report, context)
    else this.risk.decay(context)

    const compactionBoost = snapshot.compaction.summaryCount > this.scheduler.lastCompactionCount
    const decided = decideTrigger(this.scheduler, {
      snapshotId: snapshot.snapshotId,
      effectiveContextTokens: snapshot.prefixBytes,
      cumulativeTokens: snapshot.prefixBytes,
      tokensSinceCompaction: snapshot.prefixBytes,
      turn: snapshot.turn,
      compactionCount: snapshot.compaction.summaryCount,
      compactionEvent: compactionBoost,
      manual: false,
      sample: this.options.sample(),
      nowMs: this.options.clock(),
      extraCostRatio: null,
      inspectorCalls: 0,
      inFlightChecks: 0,
      rules: this.risk.list(),
    }, { config, cooldownMs: this.options.cooldownMs })
    this.scheduler = decided.state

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
    this.writeTrigger(decided.decision, snapshot)
    if (decided.decision.fire) this.writeProbe(snapshot, report)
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
    this.note(snapshot, decided.decision, action.decision, evidence.commands.length, report)
    this.trace(decided.decision, action.decision, snapshot, evidence.commands.length)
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

  private note(
    snapshot: InferenceSnapshot,
    decision: TriggerDecision,
    action: InterventionDecision,
    toolCalls: number,
    report: RuleReport | undefined,
  ): void {
    const board = this.options.status
    if (board === undefined) return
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
      },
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
    }
    board.record(note)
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
