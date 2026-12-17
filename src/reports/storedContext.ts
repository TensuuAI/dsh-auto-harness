import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import { resolveProbeCut, type ProbeCutEvent } from '../session/cuts.ts'
import { createSnapshot } from '../snapshot/prefixHash.ts'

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
  return createSnapshot({
    snapshotId: `${input.sessionId}:stored:${String(last?.seq ?? 0)}`,
    capturedAt: input.capturedAt,
    source: 'parent',
    sessionId: input.sessionId,
    turn,
    step: 0,
    model,
    systemPrompt: '',
    messages: [],
    tools: [],
    compaction: {
      summaryCount,
      surfaceReplaceGeneration: null,
      activeCompactionId: null,
    },
  })
}

/** Rough stored-log size, used when this process has no captured prompt length. */
export function storedContextTokens(events: readonly StoredEvent[]): number {
  return Math.max(0, Math.round(Buffer.byteLength(JSON.stringify(events), 'utf8') / 4))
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
