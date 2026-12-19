import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { ModelPrice, PrimaryUsage } from '../reports/cost.ts'
import { readTurnUsage, type TurnUsage } from './turnUsage.ts'

type PriceLookup = (provider: string, model: string) => Promise<ModelPrice>

interface UsageRow extends PrimaryUsage {
  sessionId: string
  lastProcessedSeq: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

interface SessionLog {
  id: string
  inheritedEventCount?: number
  snapshotEvents?: (from?: number) => readonly unknown[]
}

function emptyRow(sessionId: string): UsageRow {
  return {
    sessionId, lastProcessedSeq: -1, complete: true, estimatedCostUsd: 0,
    uncachedTokens: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
  }
}

function validRow(row: UsageRow): boolean {
  return typeof row.sessionId === 'string' && typeof row.complete === 'boolean'
    && (row.estimatedCostUsd === null || (Number.isFinite(row.estimatedCostUsd) && row.estimatedCostUsd >= 0))
    && [row.lastProcessedSeq, row.inputTokens, row.outputTokens, row.cacheReadTokens, row.cacheWriteTokens,
      row.uncachedTokens, row.totalTokens].every(n => Number.isSafeInteger(n) && n >= 0)
    && row.uncachedTokens === row.inputTokens + row.outputTokens + row.cacheWriteTokens
    && row.totalTokens === row.uncachedTokens + row.cacheReadTokens
}

function add(row: UsageRow, usage: TurnUsage | undefined, price: ModelPrice | undefined): void {
  if (!usage) {
    row.complete = false
    row.estimatedCostUsd = null
    return
  }
  row.inputTokens += usage.inputTokens
  row.outputTokens += usage.outputTokens
  row.cacheReadTokens += usage.cacheReadTokens
  row.cacheWriteTokens += usage.cacheWriteTokens
  row.uncachedTokens = row.inputTokens + row.outputTokens + row.cacheWriteTokens
  row.totalTokens = row.uncachedTokens + row.cacheReadTokens
  const rates = price?.rates
  if (row.estimatedCostUsd === null || rates === undefined) {
    row.estimatedCostUsd = null
    return
  }
  row.estimatedCostUsd += usage.inputTokens * rates.inputUsdPerToken + usage.outputTokens * rates.outputUsdPerToken
    + usage.cacheReadTokens * rates.cacheReadUsdPerToken + usage.cacheWriteTokens * rates.cacheWriteUsdPerToken
}

export class SessionUsage {
  private readonly committed = new Map<string, UsageRow>()
  private readonly pending = new Map<string, Promise<void>>()
  private readonly projected = new Map<string, UsageRow>()
  private preserve = false
  error: string | undefined
  price: PriceLookup | undefined

  constructor(private readonly path?: string) {
    if (!path) return
    try {
      const data = JSON.parse(readFileSync(path, 'utf8'))
      if (data.v !== 1 || !Array.isArray(data.rows) || !data.rows.every(validRow)) throw new Error('usage')
      for (const row of data.rows) this.committed.set(row.sessionId, row)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      this.preserve = true
      this.error = 'unreadable'
    }
  }

  get(id: string): PrimaryUsage | undefined {
    return this.projected.get(id) ?? this.committed.get(id)
  }

  all(): ReadonlyMap<string, PrimaryUsage> {
    return new Map([...this.committed, ...this.projected])
  }

  // DSH commits assistant/message after the stream completes. The projection is never persisted.
  async project(id: string, usage: TurnUsage | undefined, model: { provider: string, model: string }): Promise<void> {
    const price = await this.price?.(model.provider, model.model)
    await this.pending.get(id)
    const row = { ...(this.committed.get(id) ?? emptyRow(id)) }
    add(row, usage, price)
    this.projected.set(id, row)
  }

  sync(session: SessionLog): Promise<void> {
    const id = session.id
    const task = (this.pending.get(id) ?? Promise.resolve()).then(async () => {
      const previous = this.committed.get(id)
      const offset = Math.max(session.inheritedEventCount ?? 0, (previous?.lastProcessedSeq ?? -1) + 1)
      const events = session.snapshotEvents?.(offset)
      if (!events) return
      const row = { ...(previous ?? emptyRow(id)) }
      const prices = new Map<string, ModelPrice>()
      for (const item of events) {
        if (!item || typeof item !== 'object') continue
        const event = item as { type?: string, seq: number, data?: {
          usage?: unknown, message?: { source?: { provider?: unknown, model?: unknown } }
        } }
        if (event.type !== 'assistant/message' || !Number.isSafeInteger(event.seq) || event.seq < offset || event.seq <= row.lastProcessedSeq) continue
        const source = event.data?.message?.source
        let price: ModelPrice | undefined
        if (typeof source?.provider === 'string' && typeof source.model === 'string' && this.price) {
          const key = JSON.stringify([source.provider, source.model])
          price = prices.get(key) ?? await this.price(source.provider, source.model)
          prices.set(key, price)
        }
        add(row, readTurnUsage({ type: 'usage', usage: event.data?.usage }), price)
        row.lastProcessedSeq = event.seq
      }
      if (row.lastProcessedSeq < offset) return
      this.committed.set(id, row)
      this.projected.delete(id)
      this.save()
    }).catch(() => {
      this.error = 'usage-unavailable'
      this.projected.set(id, { ...emptyRow(id), complete: false })
    }).finally(() => {
      if (this.pending.get(id) === task) this.pending.delete(id)
    })
    this.pending.set(id, task)
    return task
  }

  private save(): void {
    if (!this.path || this.preserve) return
    try {
      mkdirSync(dirname(this.path), { recursive: true })
      const temp = `${this.path}.${randomUUID()}.tmp`
      writeFileSync(temp, JSON.stringify({ v: 1, rows: [...this.committed.values()] }), { mode: 0o600, flag: 'wx' })
      renameSync(temp, this.path)
    } catch {
      this.error = 'usage-write'
      this.preserve = true
    }
  }
}
