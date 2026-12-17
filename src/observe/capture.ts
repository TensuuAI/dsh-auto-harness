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
}

export interface ObserveCaptureOptions {
  runId: string
  now?: () => string
}

function emptyFold(): SessionFold {
  return { turn: 0, step: 0, summaryCount: 0, activeCompactionId: null, surfaceReplaceGeneration: null }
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
    if (event.type === 'compaction/summary' && data !== undefined && typeof data['compactionId'] === 'string') {
      fold.summaryCount += 1
      fold.activeCompactionId = data['compactionId']
    }
    this.folds.set(session.id, fold)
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
