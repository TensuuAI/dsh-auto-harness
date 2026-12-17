import type { JsonValue } from '../contracts/json.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'

/** Structural view of a DSH content block. The plugin does not import DSH. */
export interface ContentBlockLike {
  type: string
  text?: string
  id?: string
  name?: string
  arguments?: string
  toolName?: string
}

export interface RequestMessageLike {
  role: string
  content: string | readonly ContentBlockLike[]
  name?: string
  toolCallId?: string
}

export interface ToolSchemaLike {
  name: string
  description: string
  parameters: JsonValue
}

/**
 * Fields read from a frozen loop-built `GenerateOptions`.
 * `signal` is ignored and never stored.
 */
export interface GenerateOptionsLike {
  provider: string
  model: string
  reasoningEffort?: string
  temperature?: number
  maxTokens?: number
  stop?: readonly string[]
  system?: string
  messages: readonly RequestMessageLike[]
  tools?: readonly ToolSchemaLike[]
  sessionId?: string
}

export interface StreamChunkLike {
  type: string
  index?: number
  blockType?: string
  text?: string
  id?: string
  name?: string
  argumentsDelta?: string
  block?: ContentBlockLike
  reason?: { kind: string }
  /** Provider token counts. Only numeric fields are kept. */
  usage?: { [key: string]: unknown }
}

export interface SessionEventLike {
  type: string
  seq: number
  time?: number
  data?: unknown
}

export interface SessionLike {
  id: string
  surface?: { replaceGeneration?: number }
  /**
   * Current event log. A restored session does not republish events that
   * are already stored, so a compaction summary is also counted from here.
   */
  snapshotEvents?: () => readonly unknown[]
}

export type LlmStreamListener = (
  options: GenerateOptionsLike,
  next: () => AsyncIterable<StreamChunkLike>,
) => AsyncIterable<StreamChunkLike>

export type SessionEventListener = (session: SessionLike, event: SessionEventLike) => void

/** Cordis-shaped host. A standalone plugin registers these two listeners and no others. */
export interface ObserveHost {
  on(event: 'llm/stream', listener: LlmStreamListener): () => void
  on(event: 'session/event', listener: SessionEventListener): () => void
}

export interface DisposableAgentCreate {
  sessionId: string
  seed: readonly SessionEventLike[]
  inheritedEventCount: number
  meta: { isSeeded: true }
  parentSource: { sessionId: string; endSeq: number }
}

/** `ctx.agents.create` for one disposable seeded child. Not the subagent tool. */
export interface DisposableAgentFactory {
  create(options: DisposableAgentCreate): Promise<{ sessionId: string; snapshot: InferenceSnapshot }>
}
