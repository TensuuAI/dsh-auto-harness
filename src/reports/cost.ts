import type { TurnUsage } from '../usage/turnUsage.ts'
import type { DetectionMetrics } from './types.ts'

/**
 * Published-style flash list prices, USD per token.
 * The report labels the result as an estimate.
 */
const INPUT_USD = 0.14 / 1_000_000
const CACHE_READ_USD = 0.014 / 1_000_000
const OUTPUT_USD = 0.28 / 1_000_000

export function metricsFrom(input: {
  branch: readonly (TurnUsage | undefined)[]
  inspector: readonly (TurnUsage | undefined)[]
  latencyMs: number
}): DetectionMetrics {
  const branch = sum(input.branch)
  const all = sum([...input.branch, ...input.inspector])
  const prompt = branch.inputTokens + branch.cacheReadTokens + branch.cacheWriteTokens
  const extraTokens = all.inputTokens + all.cacheWriteTokens + all.outputTokens
  return {
    branchCacheHitRate: prompt > 0 ? branch.cacheReadTokens / prompt : null,
    inputTokens: all.inputTokens,
    cacheReadTokens: all.cacheReadTokens,
    outputTokens: all.outputTokens,
    extraTokens,
    estimatedCostUsd: (all.inputTokens + all.cacheWriteTokens) * INPUT_USD
      + all.cacheReadTokens * CACHE_READ_USD
      + all.outputTokens * OUTPUT_USD,
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
  }
}

export function overCostCap(spentExtraTokens: number, prefixBytes: number, cap: number): boolean {
  if (!(cap > 0)) return false
  const prefixTokens = Math.max(1, Math.round(prefixBytes / 4))
  return spentExtraTokens / prefixTokens >= cap
}

function sum(rows: readonly (TurnUsage | undefined)[]): { inputTokens: number, outputTokens: number, cacheReadTokens: number, cacheWriteTokens: number } {
  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  for (const row of rows) {
    if (row === undefined) continue
    inputTokens += row.inputTokens
    outputTokens += row.outputTokens
    cacheReadTokens += row.cacheReadTokens
    cacheWriteTokens += row.cacheWriteTokens
  }
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }
}
