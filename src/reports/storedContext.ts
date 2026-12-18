import type { InferenceSnapshot, SnapshotMessage, SnapshotTool } from '../contracts/snapshot.ts'
import { isJsonValue, type JsonValue } from '../contracts/json.ts'
import { resolveProbeCut, type ProbeCutEvent } from '../session/cuts.ts'
import { createSnapshot, hashPrefix } from '../snapshot/prefixHash.ts'

export interface StoredEvent extends ProbeCutEvent {
  data?: unknown
}

export interface StoredModel {
  provider: string
  model: string
  reasoningEffort?: string
}

/**
 * Manual checks freeze the latest started event: the last stored event once a
 * turn has started. The check reads that sequence once and passes it to every
 * probe as an exact cut. A caller that already knows a sequence can still pass `exact`.
 */
export function manualProbeCut(): 'latest-started' {
  return 'latest-started'
}

/** Read a model that is already current. This does not select a model. */
export function readStoredModel(events: readonly StoredEvent[], current?: StoredModel): StoredModel | undefined {
  if (isModel(current)) return current
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event === undefined) continue
    const model = modelOf(event)
    if (model !== undefined) return model
  }
  return undefined
}

/** Snapshot of the stored session log, for a check that this process has not streamed. */
export function snapshotFromStoredContext(input: {
  sessionId: string
  events: readonly StoredEvent[]
  capturedAt: string
  model?: StoredModel
}): InferenceSnapshot {
  resolveProbeCut(input.events, manualProbeCut())
  const model = readStoredModel(input.events, input.model)
  if (model === undefined) throw new Error('stored context has no model')
  const last = input.events[input.events.length - 1]
  let turn = 0
  let summaryCount = 0
  for (const event of input.events) {
    if (event.type === 'turn/end') turn += 1
    if (event.type === 'compaction/summary') summaryCount += 1
  }
  const material = promptMaterialFromStored(input.events)
  return createSnapshot({
    snapshotId: `${input.sessionId}:stored:${String(last?.seq ?? 0)}`,
    capturedAt: input.capturedAt,
    source: 'parent',
    sessionId: input.sessionId,
    turn,
    step: 0,
    model,
    systemPrompt: material.systemPrompt,
    messages: material.messages,
    tools: material.tools,
    compaction: {
      summaryCount,
      surfaceReplaceGeneration: null,
      activeCompactionId: null,
    },
  })
}

/**
 * Conversation length in tokens for a stored manual check.
 *
 * Prefer, in order:
 * 1. Observed prefix bytes from this process (`prefixBytesHint / 4`)
 * 2. The latest assistant usage prompt total (`input + cacheRead + cacheWrite`)
 * 3. Reconstructed prefix material from the post-compaction log (`prefixBytes / 4`)
 *
 * Never uses `JSON.stringify(events)` — that is the whole event log, not the
 * prompt length, and it produced five-digit percent figures in the UI.
 */
export function storedContextTokens(
  events: readonly StoredEvent[],
  prefixBytesHint?: number,
): number {
  // A zero hint is "unknown", not a one-token conversation — fall through.
  if (typeof prefixBytesHint === 'number' && Number.isFinite(prefixBytesHint) && prefixBytesHint > 0) {
    return Math.max(1, Math.round(prefixBytesHint / 4))
  }
  const fromUsage = promptTokensFromUsage(events)
  if (fromUsage !== undefined) return fromUsage
  const material = promptMaterialFromStored(events)
  const draft = {
    snapshotId: 'stored-length',
    capturedAt: '1970-01-01T00:00:00.000Z',
    source: 'parent' as const,
    sessionId: 'stored-length',
    turn: 0,
    step: 0,
    model: { provider: 'unknown', model: 'unknown' },
    systemPrompt: material.systemPrompt,
    messages: material.messages,
    tools: material.tools,
    compaction: {
      summaryCount: 0,
      surfaceReplaceGeneration: null,
      activeCompactionId: null,
    },
  }
  const { prefixBytes } = hashPrefix(draft)
  return Math.max(1, Math.round(prefixBytes / 4))
}

/** Latest observed prefix for a session, walking ticks newest-first. */
export function latestPrefixBytes(
  ticks: readonly { sessionId?: string, prefixBytes?: number }[],
  sessionId: string,
): number | undefined {
  for (let index = ticks.length - 1; index >= 0; index -= 1) {
    const tick = ticks[index]
    if (tick === undefined || tick.sessionId !== sessionId) continue
    if (typeof tick.prefixBytes === 'number' && Number.isFinite(tick.prefixBytes) && tick.prefixBytes > 0) {
      return Math.floor(tick.prefixBytes)
    }
  }
  return undefined
}

/**
 * Bytes used for ratios and `report.contextTokens`.
 * A positive `contextTokens` override (stored manual path) wins so metrics and
 * the displayed length share one denominator. Otherwise the snapshot prefix.
 */
export function conversationPrefixBytes(
  snapshot: { prefixBytes: number },
  contextTokens?: number,
): number {
  if (typeof contextTokens === 'number' && Number.isFinite(contextTokens) && contextTokens > 0) {
    return Math.max(1, Math.round(contextTokens) * 4)
  }
  return Math.max(0, Math.floor(snapshot.prefixBytes))
}

function promptTokensFromUsage(events: readonly StoredEvent[]): number | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event === undefined || event.type !== 'assistant/message') continue
    if (typeof event.data !== 'object' || event.data === null) continue
    const usage = (event.data as { usage?: unknown }).usage
    if (typeof usage !== 'object' || usage === null) continue
    const row = usage as {
      inputTokens?: unknown
      cacheReadTokens?: unknown
      cacheWriteTokens?: unknown
    }
    const input = whole(row.inputTokens)
    const cacheRead = whole(row.cacheReadTokens) ?? 0
    const cacheWrite = whole(row.cacheWriteTokens) ?? 0
    if (input === undefined) continue
    const prompt = input + cacheRead + cacheWrite
    if (prompt > 0) return prompt
  }
  return undefined
}

/**
 * Rebuild prompt material after the latest compaction or end-seed cut.
 * Seeded history before that cut is no longer in the live prefix.
 */
function promptMaterialFromStored(events: readonly StoredEvent[]): {
  systemPrompt: string
  messages: SnapshotMessage[]
  tools: SnapshotTool[]
} {
  const cut = materialCutSeq(events)
  const systemParts: string[] = []
  const messages: SnapshotMessage[] = []
  let tools: SnapshotTool[] = []
  for (const event of events) {
    if (typeof event.seq === 'number' && event.seq <= cut) continue
    if (event.type === 'system/message') {
      const text = systemText(event.data)
      if (text.length > 0) systemParts.push(text)
      continue
    }
    if (event.type === 'user/message') {
      const content = messageText(event.data, 'user')
      if (content.length > 0) messages.push({ role: 'user', content })
      continue
    }
    if (event.type === 'assistant/message') {
      const content = messageText(event.data, 'assistant')
      if (content.length > 0) messages.push({ role: 'assistant', content })
      continue
    }
    if (event.type === 'compaction/summary') {
      const summary = compactionSummaryText(event.data)
      if (summary.length > 0) messages.push({ role: 'assistant', content: summary })
      continue
    }
    if (event.type === 'request/header') {
      const next = toolsOf(event.data)
      if (next.length > 0) tools = next
    }
  }
  return {
    systemPrompt: systemParts.join('\n'),
    messages,
    tools,
  }
}

function materialCutSeq(events: readonly StoredEvent[]): number {
  let cut = -1
  for (const event of events) {
    if (typeof event.seq !== 'number') continue
    if (event.type === 'session/end-seed' || event.type === 'compaction/end') {
      cut = Math.max(cut, event.seq)
    }
  }
  return cut
}

function systemText(data: unknown): string {
  if (typeof data !== 'object' || data === null) return ''
  const row = data as { content?: unknown, message?: { content?: unknown } }
  return textBlocks(row.message?.content ?? row.content)
}

function messageText(data: unknown, role: 'user' | 'assistant'): string {
  if (typeof data !== 'object' || data === null) return ''
  const row = data as { content?: unknown, message?: { content?: unknown } }
  const content = role === 'assistant' ? (row.message?.content ?? row.content) : (row.content ?? row.message?.content)
  return textBlocks(content)
}

function compactionSummaryText(data: unknown): string {
  if (typeof data !== 'object' || data === null) return ''
  return textBlocks((data as { summary?: unknown }).summary)
}

function toolsOf(data: unknown): SnapshotTool[] {
  if (typeof data !== 'object' || data === null) return []
  const header = (data as { header?: unknown }).header
  if (typeof header !== 'object' || header === null) return []
  const tools = (header as { tools?: unknown }).tools
  if (!Array.isArray(tools)) return []
  const out: SnapshotTool[] = []
  for (const tool of tools) {
    if (typeof tool !== 'object' || tool === null) continue
    const row = tool as { name?: unknown, description?: unknown, parameters?: unknown }
    if (typeof row.name !== 'string' || row.name.length === 0) continue
    if (typeof row.description !== 'string') continue
    if (!isJsonValue(row.parameters)) continue
    out.push({
      name: row.name,
      description: row.description,
      parameters: row.parameters as JsonValue,
    })
  }
  return out
}

function textBlocks(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (typeof block !== 'object' || block === null) continue
    const row = block as { type?: unknown, text?: unknown }
    if (row.type === 'text' && typeof row.text === 'string') parts.push(row.text)
  }
  return parts.join('\n').trim()
}

function whole(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return undefined
  return Math.floor(value)
}

function isModel(value: StoredModel | undefined): value is StoredModel {
  return value !== undefined && value.provider.length > 0 && value.model.length > 0
}

function modelOf(event: StoredEvent): StoredModel | undefined {
  if (event.type === 'model/selection') return asModel(event.data)
  if (event.type !== 'request/header' || typeof event.data !== 'object' || event.data === null) return undefined
  const header = (event.data as { header?: unknown }).header
  if (typeof header !== 'object' || header === null) return undefined
  return asModel((header as { config?: unknown }).config)
}

function asModel(value: unknown): StoredModel | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as { provider?: unknown, model?: unknown, reasoningEffort?: unknown }
  if (typeof row.provider !== 'string' || row.provider.length === 0) return undefined
  if (typeof row.model !== 'string' || row.model.length === 0) return undefined
  const model: StoredModel = { provider: row.provider, model: row.model }
  if (typeof row.reasoningEffort === 'string' && row.reasoningEffort.length > 0) model.reasoningEffort = row.reasoningEffort
  return model
}
