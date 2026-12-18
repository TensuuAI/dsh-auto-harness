import type { DetectionMetrics, DetectionReport } from './types.ts'

/**
 * Single-check ratios above this are treated as the old stub-denominator bug
 * (tiny prefixBytes ≈ 18 tokens → thousands of percent, e.g. 81× / 8161%).
 *
 * Keep this well above legitimate short-session checks: a few thousand extra
 * tokens against a ~1K conversation can already land past 2×, and the cost
 * share is often higher than the uncached-token share because output is priced
 * at 2× input. Legacy stubs were ~80× and up.
 */
export const LEGACY_RATIO_CEILING = 20

/**
 * Stored context lengths at or above this look like JSON.stringify(events)/4,
 * not conversation length.
 */
export const LEGACY_CONTEXT_CEILING = 200_000

/** True when a stored metric should not be shown as a share of conversation length. */
export function isBogusRatio(value: number | null | undefined): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > LEGACY_RATIO_CEILING
}

/** True when contextTokens looks like whole-log size, not prompt length. */
export function isBogusContextTokens(value: number | undefined): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= LEGACY_CONTEXT_CEILING
}

/**
 * Drop impossible ratios and JSONL-sized context lengths from a saved report.
 * Leaves `extraTokens` and dollar estimates alone so the spend ledger stays real.
 * Idempotent: a second pass does not change a sanitized report.
 */
export function sanitizeDetectionReport(report: DetectionReport): { report: DetectionReport, changed: boolean } {
  let changed = false
  const metrics: DetectionMetrics = { ...report.metrics }
  if (isBogusRatio(metrics.extraUncachedTokenRatio)) {
    metrics.extraUncachedTokenRatio = null
    changed = true
  }
  if (isBogusRatio(metrics.estimatedCostRatio)) {
    metrics.estimatedCostRatio = null
    changed = true
  }
  let contextTokens = report.contextTokens
  if (isBogusContextTokens(contextTokens)) {
    contextTokens = undefined
    changed = true
  }
  if (!changed) return { report, changed: false }
  const next: DetectionReport = { ...report, metrics }
  if (contextTokens === undefined) delete (next as { contextTokens?: number }).contextTokens
  else next.contextTokens = contextTokens
  return { report: next, changed: true }
}

/** Sanitize every report. Returns whether any row changed. */
export function sanitizeDetectionReports(reports: readonly DetectionReport[]): {
  reports: DetectionReport[]
  changed: boolean
} {
  let changed = false
  const next = reports.map((report) => {
    const sanitized = sanitizeDetectionReport(report)
    if (sanitized.changed) changed = true
    return sanitized.report
  })
  return { reports: next, changed }
}
