import { TELEMETRY_VERSION, type FidelityTelemetry, type TelemetryRecord, type ToolCallTelemetry } from '../contracts/telemetry.ts'
import { createSnapshot } from '../snapshot/prefixHash.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { PrefixFidelityReport } from '../fidelity/verify.ts'
import { forwardCaptureOnly, interceptedToolCall, type InterceptedToolCall } from './captureOnly.ts'
import { readGenerateOptions } from './fromGenerateOptions.ts'
import type { GenerateOptionsLike, SessionEventLike, SessionLike, StreamChunkLike } from './types.ts'

interface SessionFold {
  turn: number
  step: number
  summaryCount: number
  activeCompactionId: string | null
  surfaceReplaceGeneration: number | null
  /** Ids and seqs already counted, so a live event and the log agree. */
  seenSummaries: Set<string>
  /** True after one successful read of the session log. */
  logSynced: boolean
}

export interface ObserveCaptureOptions {
  runId: string
  now?: () => string
}

function emptyFold(): SessionFold {
  return {
    turn: 0,
    step: 0,
    summaryCount: 0,
    activeCompactionId: null,
    surfaceReplaceGeneration: null,
    seenSummaries: new Set(),
    logSynced: false,
  }
}

function compactionIdOf(data: { [key: string]: unknown } | undefined): string | undefined {
  const id = data?.['compactionId']
  return typeof id === 'string' && id.length > 0 ? id : undefined
}

function summaryKey(id: string | undefined, seq: number | undefined): string | undefined {
  if (id !== undefined) return `id:${id}`
  if (seq !== undefined && Number.isSafeInteger(seq) && seq >= 0) return `seq:${String(seq)}`
  return undefined
}

/**
 * Count `compaction/summary` events already stored on the session.
 * DSH appends that event through `session.append`, which publishes
 * `session/event` and writes the same record to the session log.
 * A restored log is not published again, so the log is the durable count.
 */
function readLoggedSummaries(session: SessionLike): { count: number, lastId: string | undefined, keys: string[] } | undefined {
  if (typeof session.snapshotEvents !== 'function') return undefined
  let events: readonly unknown[]
  try {
    const read = session.snapshotEvents()
    if (!Array.isArray(read)) return undefined
    events = read
  } catch {
    return undefined
  }
  let count = 0
  let lastId: string | undefined
  const keys: string[] = []
  for (const event of events) {
    if (event === null || typeof event !== 'object') continue
    const row = event as { type?: unknown, seq?: unknown, data?: unknown }
    if (row.type !== 'compaction/summary') continue
    count += 1
    const id = compactionIdOf(dataRecord(row.data))
    if (id !== undefined) lastId = id
    const key = summaryKey(id, typeof row.seq === 'number' ? row.seq : undefined)
    if (key !== undefined) keys.push(key)
  }
  return { count, lastId, keys }
}

function dataRecord(data: unknown): { [key: string]: unknown } | undefined {
  if (data !== null && typeof data === 'object' && !Array.isArray(data)) return data as { [key: string]: unknown }
  return undefined
}

/**
 * Observe-mode capture. It reads frozen requests, records JSONL, and never
 * appends `tool/call` or calls a tool body.
 */
export class ObserveCapture {
  private readonly records: TelemetryRecord[] = []
  private readonly snapshots: InferenceSnapshot[] = []
  private readonly folds = new Map<string, SessionFold>()
  private readonly seenCallIds = new Set<string>()
  private seq = 0
  private requestCount = 0
  private readonly now: () => string

  constructor(private readonly options: ObserveCaptureOptions) {
    this.now = options.now ?? (() => new Date().toISOString())
  }

  get runId(): string {
    return this.options.runId
  }

  latest(): InferenceSnapshot | undefined {
    return this.snapshots.at(-1)
  }

  snapshotLog(): readonly InferenceSnapshot[] {
    return this.snapshots
  }

  telemetry(): readonly TelemetryRecord[] {
    return this.records
  }

  recordRequest(options: GenerateOptionsLike): InferenceSnapshot {
    const body = readGenerateOptions(options)
    const fold = this.folds.get(body.sessionId) ?? emptyFold()
    this.requestCount += 1
    const snapshot = createSnapshot({
      snapshotId: `${body.sessionId}:t${String(fold.turn)}:s${String(fold.step)}:n${String(this.requestCount)}`,
      capturedAt: this.now(),
      source: 'parent',
      sessionId: body.sessionId,
      turn: fold.turn,
      step: fold.step,
      model: body.model,
      systemPrompt: body.systemPrompt,
      messages: body.messages,
      tools: body.tools,
      compaction: {
        summaryCount: fold.summaryCount,
        surfaceReplaceGeneration: fold.surfaceReplaceGeneration,
        activeCompactionId: fold.activeCompactionId,
      },
    })
    this.snapshots.push(snapshot)
    this.push({
      v: TELEMETRY_VERSION,
      ts: snapshot.capturedAt,
      runId: this.runId,
      seq: this.seq,
      type: 'snapshot',
      snapshot,
    })
    this.seq += 1
    return snapshot
  }

  recordEvent(session: SessionLike, event: SessionEventLike): void {
    const fold = this.folds.get(session.id) ?? emptyFold()
    const generation = session.surface?.replaceGeneration
    if (generation !== undefined && Number.isSafeInteger(generation) && generation >= 0) {
      fold.surfaceReplaceGeneration = generation
    }
    const data = dataRecord(event.data)
    if (event.type === 'step/start' && data !== undefined) {
      if (typeof data['turn'] === 'number') fold.turn = data['turn']
      if (typeof data['step'] === 'number') fold.step = data['step']
    }
    this.folds.set(session.id, fold)
    this.adoptLoggedSummaries(session.id, session, event.type === 'compaction/summary')
    if (event.type === 'compaction/summary') this.rememberSummary(session.id, summaryKey(compactionIdOf(data), event.seq), compactionIdOf(data))
    if (event.type === 'tool/call' && data !== undefined && typeof data['name'] === 'string') {
      const raw = typeof data['arguments'] === 'string' ? data['arguments'] : ''
      const call = interceptedToolCall(
        typeof data['callId'] === 'string' ? data['callId'] : `event-${String(event.seq)}`,
        data['name'],
        raw,
      )
      if (typeof data['command'] === 'string') call.command = data['command']
      this.recordInterceptedCall(call)
    }
  }

  /**
   * Raise the summary count to the session log when that log can be read.
   * A forced read runs on each model call and on each live summary. Other
   * events read the log once, so a restored summary is visible on the next turn.
   */
  adoptLoggedSummaries(sessionId: string, session: SessionLike, force = false): void {
    const fold = this.folds.get(sessionId) ?? emptyFold()
    if (!force && fold.logSynced) {
      this.folds.set(sessionId, fold)
      return
    }
    const logged = readLoggedSummaries(session)
    if (logged === undefined) {
      this.folds.set(sessionId, fold)
      return
    }
    if (logged.count > fold.summaryCount) fold.summaryCount = logged.count
    for (const key of logged.keys) fold.seenSummaries.add(key)
    if (logged.lastId !== undefined) fold.activeCompactionId = logged.lastId
    fold.logSynced = true
    this.folds.set(sessionId, fold)
  }

  private rememberSummary(sessionId: string, key: string | undefined, id: string | undefined): void {
    const fold = this.folds.get(sessionId) ?? emptyFold()
    if (key !== undefined && fold.seenSummaries.has(key)) {
      if (id !== undefined) fold.activeCompactionId = id
      this.folds.set(sessionId, fold)
      return
    }
    if (key !== undefined) fold.seenSummaries.add(key)
    fold.summaryCount += 1
    if (id !== undefined) fold.activeCompactionId = id
    this.folds.set(sessionId, fold)
  }

  recordInterceptedCall(call: InterceptedToolCall): void {
    if (this.seenCallIds.has(call.id)) return
    this.seenCallIds.add(call.id)
    const row: ToolCallTelemetry = {
      v: TELEMETRY_VERSION,
      ts: this.now(),
      runId: this.runId,
      seq: this.seq,
      type: 'tool_call',
      name: call.name,
      arguments: call.arguments,
      intercepted: true,
    }
    if (call.command !== undefined) row.command = call.command
    this.push(row)
    this.seq += 1
  }

  recordFidelity(report: PrefixFidelityReport): void {
    const row: FidelityTelemetry = {
      v: TELEMETRY_VERSION,
      ts: this.now(),
      runId: this.runId,
      seq: this.seq,
      type: 'fidelity',
      ok: report.ok,
      prefixHashEqual: report.prefixHashEqual,
      extendsPrefix: report.extendsPrefix,
      parentPrefixHash: report.parentPrefixHash,
      childPrefixHash: report.childPrefixHash,
      sharedPrefixHash: report.sharedPrefixHash,
      sharedMessageCount: report.sharedMessageCount,
    }
    this.push(row)
    this.seq += 1
  }

  forwardCaptureOnly(source: AsyncIterable<StreamChunkLike>): AsyncGenerator<StreamChunkLike> {
    return forwardCaptureOnly(source, (call) => { this.recordInterceptedCall(call) })
  }

  takeSeq(): number {
    const seq = this.seq
    this.seq += 1
    return seq
  }

  appendRecord(record: TelemetryRecord): void {
    this.push(record)
  }

  private push(record: TelemetryRecord): void {
    this.records.push(record)
  }
}
