import type { InferenceSnapshot } from './snapshot.ts'
import type { JsonValue } from './json.ts'

/** Every JSONL row uses this version. Readers must reject any other value. */
export const TELEMETRY_VERSION = 1 as const

export type TelemetryType =
  | 'snapshot'
  | 'probe'
  | 'tool_call'
  | 'command'
  | 'file_diff'
  | 'rule_verdict'
  | 'fidelity'

interface TelemetryBase {
  v: typeof TELEMETRY_VERSION
  ts: string
  runId: string
  seq: number
  type: TelemetryType
}

export interface SnapshotTelemetry extends TelemetryBase {
  type: 'snapshot'
  snapshot: InferenceSnapshot
}

export interface ProbeTelemetry extends TelemetryBase {
  type: 'probe'
  mode: 'fork' | 'replay'
  intercept: 'capture-only'
  baselineSnapshotId: string
  observedSnapshotId: string
  task: string
}

export interface ToolCallTelemetry extends TelemetryBase {
  type: 'tool_call'
  name: string
  arguments: JsonValue
  command?: string
  intercepted: true
}

export interface CommandTelemetry extends TelemetryBase {
  type: 'command'
  command: string
  intercepted: true
}

export interface FileDiffTelemetry extends TelemetryBase {
  type: 'file_diff'
  path: string
  status: 'added' | 'modified' | 'deleted'
  applied: boolean
}

export interface RuleVerdictTelemetry extends TelemetryBase {
  type: 'rule_verdict'
  ruleId: string
  pass: boolean
  reason: string
  evidenceSeqs: readonly number[]
}

export interface FidelityTelemetry extends TelemetryBase {
  type: 'fidelity'
  ok: boolean
  prefixHashEqual: boolean
  extendsPrefix: boolean
  parentPrefixHash: string
  childPrefixHash: string
  sharedPrefixHash: string
  sharedMessageCount: number
}

export type TelemetryRecord =
  | SnapshotTelemetry
  | ProbeTelemetry
  | ToolCallTelemetry
  | CommandTelemetry
  | FileDiffTelemetry
  | RuleVerdictTelemetry
  | FidelityTelemetry
