import { ContractError, isJsonValue, type JsonValue } from './json.ts'

/**
 * Locked schema for one effective inference input.
 *
 * `prefixHash` covers provider, model, sampling controls, system prompt,
 * tool schemas, and messages. Identity fields (`snapshotId`, `sessionId`,
 * `capturedAt`, `source`) stay outside the hash so a replay in a fresh
 * session can still prove the request prefix.
 *
 * DSH has no field named compaction epoch. `compaction` is this contract's
 * derived counter: `summaryCount` is the number of committed
 * `compaction/summary` events, and `surfaceReplaceGeneration` is
 * `SessionSurface.replaceGeneration` when the host exposes it.
 */
export const INFERENCE_SNAPSHOT_VERSION = 1 as const

export type SnapshotSource = 'parent' | 'fork-child' | 'replay'

export interface SnapshotModel {
  provider: string
  model: string
  reasoningEffort?: string
  temperature?: number
  maxTokens?: number
  stop?: readonly string[]
}

export interface SnapshotToolCall {
  id: string
  name: string
  arguments: JsonValue
}

export interface SnapshotMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  name?: string
  toolCallId?: string
  toolCalls?: readonly SnapshotToolCall[]
}

export interface SnapshotTool {
  name: string
  description: string
  parameters: JsonValue
}

export interface CompactionEpoch {
  summaryCount: number
  surfaceReplaceGeneration: number | null
  activeCompactionId: string | null
}

export interface InferenceSnapshot {
  schemaVersion: typeof INFERENCE_SNAPSHOT_VERSION
  snapshotId: string
  capturedAt: string
  source: SnapshotSource
  sessionId: string
  parentSessionId?: string
  turn: number
  step: number
  model: SnapshotModel
  systemPrompt: string
  messages: readonly SnapshotMessage[]
  tools: readonly SnapshotTool[]
  compaction: CompactionEpoch
  prefixHash: string
  prefixBytes: number
}

export interface SnapshotDraft {
  snapshotId: string
  capturedAt: string
  source: SnapshotSource
  sessionId: string
  parentSessionId?: string
  turn: number
  step: number
  model: SnapshotModel
  systemPrompt: string
  messages: readonly SnapshotMessage[]
  tools: readonly SnapshotTool[]
  compaction: CompactionEpoch
}

function requireText(value: string, label: string): void {
  if (value.trim().length === 0) throw new ContractError(`${label} must be non-empty`)
}

function requireWhole(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ContractError(`${label} must be a non-negative integer`)
  }
}

export function assertSnapshotDraft(draft: SnapshotDraft): void {
  requireText(draft.snapshotId, 'snapshotId')
  requireText(draft.capturedAt, 'capturedAt')
  requireText(draft.sessionId, 'sessionId')
  if (draft.parentSessionId !== undefined) requireText(draft.parentSessionId, 'parentSessionId')
  requireWhole(draft.turn, 'turn')
  requireWhole(draft.step, 'step')
  requireText(draft.model.provider, 'model.provider')
  requireText(draft.model.model, 'model.model')
  if (draft.model.reasoningEffort !== undefined) requireText(draft.model.reasoningEffort, 'model.reasoningEffort')
  if (draft.model.temperature !== undefined && !Number.isFinite(draft.model.temperature)) {
    throw new ContractError('model.temperature must be finite')
  }
  if (draft.model.maxTokens !== undefined) requireWhole(draft.model.maxTokens, 'model.maxTokens')
  requireWhole(draft.compaction.summaryCount, 'compaction.summaryCount')
  if (draft.compaction.surfaceReplaceGeneration !== null) {
    requireWhole(draft.compaction.surfaceReplaceGeneration, 'compaction.surfaceReplaceGeneration')
  }
  for (const tool of draft.tools) {
    requireText(tool.name, 'tool.name')
    if (!isJsonValue(tool.parameters)) throw new ContractError(`tool ${tool.name} parameters must be JSON`)
  }
  for (const message of draft.messages) {
    if (message.toolCalls !== undefined) {
      for (const call of message.toolCalls) {
        requireText(call.id, 'toolCall.id')
        requireText(call.name, 'toolCall.name')
        if (!isJsonValue(call.arguments)) throw new ContractError(`tool call ${call.id} arguments must be JSON`)
      }
    }
  }
}
