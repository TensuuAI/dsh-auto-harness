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

/** Extra check tokens divided by the conversation length. The length is `prefixBytes / 4`. */
export function extraCostRatio(spentExtraTokens: number, prefixBytes: number): number {
  const prefixTokens = Math.max(1, Math.round(prefixBytes / 4))
  return spentExtraTokens / prefixTokens
}

export function overCostCap(spentExtraTokens: number, prefixBytes: number, cap: number): boolean {
  if (!(cap > 0)) return false
  return extraCostRatio(spentExtraTokens, prefixBytes) >= cap
}

export interface SessionCostStatus {
  sessionId: string
  /** True when extra check tokens are at or above the cap for the latest prefix. */
  costCapReached: boolean
  /** Spent extra tokens divided by the latest conversation length. Null when that length is unknown. */
  extraCostRatio: number | null
  extraCostCap: number
  spentExtraTokens: number
  prefixBytes: number | null
}

interface CostTick {
  sessionId: string
  prefixBytes?: number
}

interface CostReport {
  sessionId: string
  metrics?: { extraTokens?: number }
  contextTokens?: number
}

/**
 * One row per session that has a check report or a recorded turn.
 * The prefix is the latest recorded turn. A report's context length is used
 * only when that turn has no prefix yet.
 */
export function sessionCostStatuses(input: {
  cap: number | undefined
  reports: readonly CostReport[]
  ticks: readonly CostTick[]
  /** Totals that remain after reports leave the saved list. A listed session uses this instead of summing reports. */
  spentBySession?: Readonly<Record<string, number>>
}): SessionCostStatus[] {
  const cap = clampCap(input.cap)
  const ids = new Set<string>()
  for (const report of input.reports) {
    if (report.sessionId.length > 0) ids.add(report.sessionId)
  }
  for (const tick of input.ticks) {
    if (tick.sessionId.length > 0) ids.add(tick.sessionId)
  }
  if (input.spentBySession !== undefined) {
    for (const sessionId of Object.keys(input.spentBySession)) {
      if (sessionId.length > 0) ids.add(sessionId)
    }
  }
  const rows: SessionCostStatus[] = []
  for (const sessionId of [...ids].sort()) {
    let spent = 0
    let contextTokens: number | undefined
    const listed = input.spentBySession !== undefined && Object.hasOwn(input.spentBySession, sessionId)
      ? input.spentBySession[sessionId]
      : undefined
    for (const report of input.reports) {
      if (report.sessionId !== sessionId) continue
      const extra = report.metrics?.extraTokens
      if (listed === undefined && typeof extra === 'number' && Number.isFinite(extra) && extra > 0) spent += extra
      if (typeof report.contextTokens === 'number' && Number.isFinite(report.contextTokens) && report.contextTokens > 0) {
        contextTokens = report.contextTokens
      }
    }
    if (typeof listed === 'number' && Number.isFinite(listed) && listed >= 0) spent = listed
    let prefixBytes: number | null = null
    for (let index = input.ticks.length - 1; index >= 0; index -= 1) {
      const tick = input.ticks[index]
      if (tick === undefined || tick.sessionId !== sessionId) continue
      if (typeof tick.prefixBytes === 'number' && Number.isFinite(tick.prefixBytes) && tick.prefixBytes >= 0) {
        prefixBytes = Math.floor(tick.prefixBytes)
        break
      }
    }
    if (prefixBytes === null && contextTokens !== undefined) prefixBytes = Math.round(contextTokens * 4)
    const ratio = prefixBytes === null ? null : extraCostRatio(spent, prefixBytes)
    rows.push({
      sessionId,
      costCapReached: prefixBytes !== null && overCostCap(spent, prefixBytes, cap),
      extraCostRatio: ratio,
      extraCostCap: cap,
      spentExtraTokens: spent,
      prefixBytes,
    })
  }
  return rows
}

function clampCap(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0.05
  return Math.min(1, Math.max(0, value))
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
