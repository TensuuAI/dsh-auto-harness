import type { TurnUsage } from '../usage/turnUsage.ts'
import type { DetectionMetrics, PricingSource } from './types.ts'

/** USD per token. */
export interface TokenRates {
  inputUsdPerToken: number
  outputUsdPerToken: number
  cacheReadUsdPerToken: number
  cacheWriteUsdPerToken: number
}

/** A price for one provider/model route. `unknown` carries no rates. */
export interface ModelPrice {
  source: PricingSource
  rates?: TokenRates
  route?: string
}

/**
 * Published DeepSeek Flash list prices, USD per million tokens.
 * Used only when `llm.resolveModelInfo` has no price and the route is that model.
 */
const FLASH_PER_MILLION = { input: 0.14, output: 0.28, cacheRead: 0.014, cacheWrite: 0.14 }

interface UsageSum {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export function metricsFrom(input: {
  branch: readonly (TurnUsage | undefined)[]
  inspector: readonly (TurnUsage | undefined)[]
  latencyMs: number
  prefixBytes?: number
  branchPrice?: ModelPrice
  inspectorPrice?: ModelPrice
}): DetectionMetrics {
  const branch = sum(input.branch)
  const inspector = sum(input.inspector)
  const all = sum([...input.branch, ...input.inspector])
  const prompt = branch.inputTokens + branch.cacheReadTokens + branch.cacheWriteTokens
  const extraTokens = all.inputTokens + all.cacheWriteTokens + all.outputTokens
  const priced = priceUsage(branch, input.branchPrice, inspector, input.inspectorPrice)
  const inputRate = priced.inputUsdPerToken
  return {
    branchCacheHitRate: prompt > 0 ? branch.cacheReadTokens / prompt : null,
    inputTokens: all.inputTokens,
    cacheReadTokens: all.cacheReadTokens,
    outputTokens: all.outputTokens,
    extraTokens,
    extraUncachedTokenRatio: null,
    estimatedCostUsd: priced.usd ?? null,
    estimatedCostRatio: null,
    pricingSource: priced.source,
    ...priced.route === undefined ? {} : { pricingRoute: priced.route },
    ...inputRate === undefined ? {} : { pricingInputUsdPerToken: inputRate },
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
  }
}

/** True for the published Flash model. Other ids do not inherit its list price. */
export function isPublishedFlashRoute(provider: string, model: string): boolean {
  const name = model.trim().toLowerCase()
  const flash = name === 'deepseek-flash' || name.endsWith('/deepseek-flash')
  return flash && (provider === 'deepseek' || provider === 'deepseek-account' || provider === 'deepseek-official')
}

/**
 * Read a price from `llm.resolveModelInfo`.
 * `cost.input`, `cost.output`, `cost.cacheRead`, and `cost.cacheWrite` are USD per million tokens.
 * All zeros, or a missing block, is not a price. Flash then uses the published list. Every other route stays unknown.
 */
export function priceFromModelInfo(info: unknown, route?: { provider: string, model: string }): ModelPrice {
  const label = route === undefined ? undefined : `${route.provider}/${route.model}`
  const listed = ratesFromInfo(info)
  if (listed !== undefined) {
    return { source: 'model-info', rates: listed, ...label === undefined ? {} : { route: label } }
  }
  if (route !== undefined && isPublishedFlashRoute(route.provider, route.model)) {
    return {
      source: 'published-fallback',
      rates: perToken(FLASH_PER_MILLION),
      ...label === undefined ? {} : { route: label },
    }
  }
  return { source: 'unknown', ...label === undefined ? {} : { route: label } }
}

export interface PrimaryUsage {
  uncachedTokens: number
  totalTokens: number
  estimatedCostUsd: number | null
  complete: boolean
}

export interface DetectionUsage {
  extraTokens: number
  totalTokens: number | null
  estimatedCostUsd: number | null
  complete: boolean
}

function share(extra: number | null, primary: number | null | undefined): number | null {
  if (extra === null || !Number.isFinite(extra) || extra < 0) return null
  if (primary == null || !Number.isFinite(primary) || primary <= 0) return null
  return extra / primary
}

export function usageRatios(primary: PrimaryUsage | undefined, detection: DetectionUsage) {
  const complete = primary?.complete && detection.complete
  return {
    extraTotalTokenRatio: complete ? share(detection.totalTokens, primary.totalTokens) : null,
    estimatedExtraCostRatio: complete ? share(detection.estimatedCostUsd, primary.estimatedCostUsd) : null,
  }
}

type BudgetState = 'unknown' | 'available' | 'reached' | 'disabled'

export function budgetStatus(primary: PrimaryUsage | undefined, detection: DetectionUsage, limit: number) {
  const cap = clampCap(limit)
  const ratio = primary?.complete && detection.complete ? share(detection.extraTokens, primary.uncachedTokens) : null
  const state: BudgetState = cap === 0 ? 'disabled' : ratio === null ? 'unknown' : ratio >= cap ? 'reached' : 'available'
  return { state, ratio, cap }
}

export function overCostCap(spentExtraTokens: number, uncachedTokens: number, cap: number): boolean {
  const ratio = share(spentExtraTokens, uncachedTokens)
  return cap > 0 && ratio !== null && ratio >= cap
}

export interface SessionCostStatus {
  sessionId: string
  budgetState: BudgetState
  primaryTotalTokens: number | null
  primaryUncachedTokens: number | null
  detectionTotalTokens: number | null
  extraTotalTokenRatio: number | null
  costCapReached: boolean
  extraCostRatio: number | null
  /** Same number as `extraCostRatio`, named as a token share. */
  extraUncachedTokenRatio: number | null
  /** Cache-read share from the latest report. Null when that report did not measure it. */
  cacheHitRate: number | null
  /** Sum of estimated extra dollars. Null when any saved report has no price. */
  estimatedExtraCostUsd: number | null
  estimatedExtraCostRatio: number | null
  /** Price source of the latest report. Null when no report recorded one. */
  pricingSource: PricingSource | null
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
  metrics?: {
    extraTokens?: number
    branchCacheHitRate?: number | null
    estimatedCostUsd?: number | null
    pricingSource?: PricingSource
    pricingInputUsdPerToken?: number
  }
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
  primaryBySession?: ReadonlyMap<string, PrimaryUsage>
  detectionUsage?: (id: string) => DetectionUsage
}): SessionCostStatus[] {
  const cap = clampCap(input.cap)
  const ids = new Set(input.primaryBySession?.keys())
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
    let contextTokens: number | undefined
    let cacheHitRate: number | null = null
    let pricingSource: PricingSource | null = null
    let reportedTokens = 0
    let estimatedUsd = 0
    let estimateKnown = true
    let sawReport = false
    const listed = input.spentBySession !== undefined && Object.hasOwn(input.spentBySession, sessionId)
      ? input.spentBySession[sessionId]
      : undefined
    for (const report of input.reports) {
      if (report.sessionId !== sessionId) continue
      sawReport = true
      const extra = report.metrics?.extraTokens
      if (typeof extra === 'number' && Number.isFinite(extra) && extra > 0) reportedTokens += extra
      if (typeof report.contextTokens === 'number' && Number.isFinite(report.contextTokens) && report.contextTokens > 0) {
        contextTokens = report.contextTokens
      }
      const hit = report.metrics?.branchCacheHitRate
      if (hit === null || (typeof hit === 'number' && Number.isFinite(hit))) cacheHitRate = hit
      const source = report.metrics?.pricingSource
      if (source === 'model-info' || source === 'published-fallback' || source === 'mixed' || source === 'unknown') {
        pricingSource = source
      }
      const usd = report.metrics?.estimatedCostUsd
      if (typeof usd === 'number' && Number.isFinite(usd) && usd >= 0) estimatedUsd += usd
      else estimateKnown = false
    }
    const spent = listed ?? reportedTokens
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
    const primary = input.primaryBySession?.get(sessionId)
    const detection = input.detectionUsage?.(sessionId) ?? {
      extraTokens: spent,
      totalTokens: null,
      complete: true,
      estimatedCostUsd: sawReport && estimateKnown && reportedTokens === spent ? estimatedUsd : null,
    }
    const { state, ratio } = budgetStatus(primary, detection, cap)
    rows.push({
      sessionId,
      budgetState: state,
      primaryTotalTokens: primary?.complete ? primary.totalTokens : null,
      primaryUncachedTokens: primary?.complete ? primary.uncachedTokens : null,
      detectionTotalTokens: detection.complete ? detection.totalTokens : null,
      costCapReached: state === 'reached',
      extraCostRatio: ratio,
      extraUncachedTokenRatio: ratio,
      cacheHitRate,
      estimatedExtraCostUsd: detection.complete ? detection.estimatedCostUsd : null,
      ...usageRatios(primary, detection),
      pricingSource,
      extraCostCap: cap,
      spentExtraTokens: detection.extraTokens,
      prefixBytes,
    })
  }
  return rows
}

function clampCap(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0.05
  return Math.min(1, Math.max(0, value))
}

function perToken(perMillion: { input: number, output: number, cacheRead: number, cacheWrite: number }): TokenRates {
  return {
    inputUsdPerToken: perMillion.input / 1_000_000,
    outputUsdPerToken: perMillion.output / 1_000_000,
    cacheReadUsdPerToken: perMillion.cacheRead / 1_000_000,
    cacheWriteUsdPerToken: perMillion.cacheWrite / 1_000_000,
  }
}

function ratesFromInfo(info: unknown): TokenRates | undefined {
  if (typeof info !== 'object' || info === null) return undefined
  const cost = (info as { cost?: unknown }).cost
  if (typeof cost !== 'object' || cost === null) return undefined
  const row = cost as { input?: unknown, output?: unknown, cacheRead?: unknown, cacheWrite?: unknown }
  const input = row.input
  const output = row.output
  const cacheRead = row.cacheRead
  const cacheWrite = row.cacheWrite
  if (typeof input !== 'number' || typeof output !== 'number' || typeof cacheRead !== 'number' || typeof cacheWrite !== 'number') {
    return undefined
  }
  if (![input, output, cacheRead, cacheWrite].every((value) => Number.isFinite(value) && value >= 0)) return undefined
  if (input === 0 && output === 0 && cacheRead === 0 && cacheWrite === 0) return undefined
  return perToken({ input, output, cacheRead, cacheWrite })
}

function priceUsage(
  branch: UsageSum,
  branchPrice: ModelPrice | undefined,
  inspector: UsageSum,
  inspectorPrice: ModelPrice | undefined,
): { usd?: number, source: PricingSource, route?: string, inputUsdPerToken?: number } {
  const parts: { usage: UsageSum, price: ModelPrice | undefined }[] = []
  if (tokenCount(branch) > 0) parts.push({ usage: branch, price: branchPrice })
  if (tokenCount(inspector) > 0) parts.push({ usage: inspector, price: inspectorPrice })
  const chosen = parts.length > 0 ? parts : [
    { usage: branch, price: branchPrice },
    { usage: inspector, price: inspectorPrice },
  ].filter((part) => part.price !== undefined)
  if (chosen.length === 0) return { source: 'unknown' }
  if (chosen.some((part) => part.price?.rates === undefined || part.price.source === 'unknown')) return { source: 'unknown' }
  let usd = 0
  for (const part of chosen) {
    const rates = part.price?.rates
    if (rates === undefined) return { source: 'unknown' }
    usd += part.usage.inputTokens * rates.inputUsdPerToken
      + part.usage.cacheWriteTokens * rates.cacheWriteUsdPerToken
      + part.usage.cacheReadTokens * rates.cacheReadUsdPerToken
      + part.usage.outputTokens * rates.outputUsdPerToken
  }
  const sources = new Set(chosen.map((part) => part.price?.source))
  const source: PricingSource = sources.size === 1
    ? (chosen[0]?.price?.source ?? 'unknown')
    : 'mixed'
  const inputUsdPerToken = branchPrice?.rates?.inputUsdPerToken ?? inspectorPrice?.rates?.inputUsdPerToken
  const route = source === 'mixed' ? undefined : chosen[0]?.price?.route
  return {
    usd,
    source,
    ...route === undefined ? {} : { route },
    ...inputUsdPerToken === undefined ? {} : { inputUsdPerToken },
  }
}

function tokenCount(usage: UsageSum): number {
  return usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
}

function sum(rows: readonly (TurnUsage | undefined)[]): UsageSum {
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
