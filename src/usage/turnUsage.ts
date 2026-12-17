import { cacheHitRate } from './cacheHitRate.ts'

/** Provider counts copied from one `llm/stream` usage chunk. No prompt text. */
export interface TurnUsage {
  inputTokens: number
  outputTokens: number
  /** Omitted adapter fields are measured zeros. A missing chunk stays absent. */
  cacheReadTokens: number
  cacheWriteTokens: number
  totalTokens: number | null
}

export interface UsageTotals {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** Cache-read tokens divided by the prompt total. Null when the prompt total is 0. */
  cacheHitRate: number | null
  /**
   * Uncached prompt share: input plus cache-write, divided by the prompt total.
   * This is not a fork/parent ratio. Null when the prompt total is 0.
   */
  extraCostRatio: number | null
}

function whole(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return undefined
  return Math.floor(value)
}

/**
 * Read the last provider usage sample on a stream chunk.
 * Cache fields that the adapter omitted are zeros, because that adapter drops zeros.
 * A chunk that is not usage, or whose required counts are not safe integers, is ignored.
 */
export function readTurnUsage(chunk: { type?: unknown, usage?: unknown }): TurnUsage | undefined {
  if (chunk.type !== 'usage') return undefined
  const usage = chunk.usage
  if (typeof usage !== 'object' || usage === null || Array.isArray(usage)) return undefined
  const row = usage as { [key: string]: unknown }
  const inputTokens = whole(row['inputTokens'])
  const outputTokens = whole(row['outputTokens'])
  if (inputTokens === undefined || outputTokens === undefined) return undefined
  const cacheRead = row['cacheReadTokens'] === undefined ? 0 : whole(row['cacheReadTokens'])
  const cacheWrite = row['cacheWriteTokens'] === undefined ? 0 : whole(row['cacheWriteTokens'])
  if (cacheRead === undefined || cacheWrite === undefined) return undefined
  const totalValue = row['totalTokens']
  let totalTokens: number | null = null
  if (totalValue !== undefined && totalValue !== null) {
    const parsed = whole(totalValue)
    if (parsed === undefined) return undefined
    totalTokens = parsed
  }
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    totalTokens,
  }
}

/** Sum recorded turns. An empty list stays undefined so the summary can keep "not measured". */
export function aggregateUsage(rows: readonly (TurnUsage | undefined)[]): UsageTotals | undefined {
  const present = rows.filter((row): row is TurnUsage => row !== undefined)
  if (present.length === 0) return undefined
  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  for (const row of present) {
    inputTokens += row.inputTokens
    outputTokens += row.outputTokens
    cacheReadTokens += row.cacheReadTokens
    cacheWriteTokens += row.cacheWriteTokens
  }
  const prompt = inputTokens + cacheReadTokens + cacheWriteTokens
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheHitRate: cacheHitRate(inputTokens, cacheReadTokens, cacheWriteTokens),
    extraCostRatio: prompt > 0 ? (inputTokens + cacheWriteTokens) / prompt : null,
  }
}
