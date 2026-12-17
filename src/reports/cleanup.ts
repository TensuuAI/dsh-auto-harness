export const DAY_MS = 24 * 60 * 60 * 1000
export const DEFAULT_CLEANUP_DAYS = 7
export const CLEANUP_INTERVAL_MS = 60 * 60 * 1000

export function cleanupDaysOf(value: number): number {
  const days = Math.floor(value)
  if (!Number.isFinite(days) || days < 1) return DEFAULT_CLEANUP_DAYS
  return Math.min(3650, days)
}

/** A record older than this instant is past the retention window. */
export function cleanupCutoffMs(nowMs: number, days: number): number {
  return nowMs - cleanupDaysOf(days) * DAY_MS
}

export interface CleanupTarget {
  pruneOlderThan(cutoffMs: number): number
}

/**
 * Delete persisted reports and status notes older than the configured number
 * of days. A disabled switch leaves both files untouched.
 * This does not delete session directories. DSH has no native session delete.
 */
export function runResultCleanup(input: {
  reports: CleanupTarget
  status: CleanupTarget
  enabled: boolean
  days: number
  nowMs: number
}): { removedReports: number, removedNotes: number } {
  if (input.enabled !== true) return { removedReports: 0, removedNotes: 0 }
  const cutoff = cleanupCutoffMs(input.nowMs, input.days)
  return {
    removedReports: input.reports.pruneOlderThan(cutoff),
    removedNotes: input.status.pruneOlderThan(cutoff),
  }
}

/** Run cleanup immediately, then on a timer. The returned function clears that timer. */
export function startResultCleanup(input: { run: () => void, intervalMs: number }): () => void {
  const run = () => {
    try {
      input.run()
    } catch {
      // A failed prune must not take down the plugin.
    }
  }
  run()
  const timer = setInterval(run, input.intervalMs)
  if (typeof timer.unref === 'function') timer.unref()
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    clearInterval(timer)
  }
}
