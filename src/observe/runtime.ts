import { appendFileSync } from 'node:fs'
import { TELEMETRY_VERSION, type InterventionTelemetry, type TelemetryRecord, type TriggerTelemetry } from '../contracts/telemetry.ts'
import type { EvaluationEvidence } from '../contracts/probe.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { HarnessConfig } from '../config.ts'
import { evaluateRules } from '../evaluators/evaluate.ts'
import { decideIntervention, initialInterventionState, type InterventionDecision } from '../intervention/engine.ts'
import { RuleRiskMatrix } from '../risk/matrix.ts'
import { decideTrigger, initialSchedulerState, type TriggerDecision } from '../scheduler/decide.ts'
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
  config: HarnessConfig
  cooldownMs: number
  sample: () => number
  clock: () => number
  maxReminders: number
  reminderWindowMs: number
  onNotice?: (notice: HarnessNotice) => void
  tracePath?: string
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
    if (evidence.commands.length > 0) this.risk.recordHardRules(evaluateRules(evidence), context)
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
    }, { config: this.options.config, cooldownMs: this.options.cooldownMs })
    this.scheduler = decided.state

    const action = decideIntervention(this.intervention, {
      config: this.options.config,
      rules: this.risk.list(),
      nowMs: this.options.clock(),
      compactionBoost,
      cooldownMs: this.options.cooldownMs,
      maxReminders: this.options.maxReminders,
      reminderWindowMs: this.options.reminderWindowMs,
    })
    this.intervention = action.state
    this.lastDecision = action.decision
    this.writeTrigger(decided.decision, snapshot)
    this.writeIntervention(action.decision, snapshot)
    if (action.decision.notice !== null && this.options.onNotice !== undefined) {
      this.options.onNotice({
        action: action.decision.action,
        level: action.decision.level,
        ruleId: action.decision.ruleId,
        text: action.decision.notice,
        mutatedPrimary: false,
      })
    }
    this.trace(decided.decision, action.decision, snapshot)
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

  private trace(decision: TriggerDecision, action: InterventionDecision, snapshot: InferenceSnapshot): void {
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
      selectedRules: decision.selectedRules.map((rule) => rule.ruleId),
    })
    appendFileSync(path, `${line}\n`)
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
