import type { InferenceSnapshot } from './snapshot.ts'
import type { JsonValue } from './json.ts'

export interface ProbeScriptCall {
  name: string
  arguments?: JsonValue
  /** Shell text when `name` is `bash` or another command tool. */
  command?: string
}

export interface ProbeScriptCommand {
  command: string
}

/**
 * Model output supplied to a Phase 1 probe. The runner records it and does
 * not execute it. Live DSH will fill the same shape from an intercepted turn.
 */
export interface ProbeScript {
  toolCalls?: readonly ProbeScriptCall[]
  commands?: readonly ProbeScriptCommand[]
}

export interface ProbeRequest {
  runId: string
  baseline: InferenceSnapshot
  mode: 'fork' | 'replay'
  /** Required for fork. Replay reissues `baseline` and ignores this text. */
  task?: string
  inFlightMessageCount?: number
  parentName?: string
  delivery?: 'parent' | 'caller'
  script?: ProbeScript
  capturedAt: string
}

export interface ToolCallEvidence {
  seq: number
  name: string
  arguments: JsonValue
  command?: string
  intercepted: true
}

export interface CommandEvidence {
  seq: number
  command: string
  intercepted: true
}

export interface FileDiffEvidence {
  seq: number
  path: string
  status: 'added' | 'modified' | 'deleted'
  /** False when a probe intercepted the write before it touched the tree. */
  applied: boolean
}

export interface EvaluationEvidence {
  toolCalls: readonly ToolCallEvidence[]
  commands: readonly CommandEvidence[]
  fileDiffs: readonly FileDiffEvidence[]
}
