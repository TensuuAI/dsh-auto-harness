export interface HistoryLabels {
  compaction: string
  manual: string
}

export interface HistoryEntry {
  reportNumber: string
  trigger: string
}

/** Newest report number first. Every stored round stays in the list. */
export function newestFirst<T extends { reportNumber: string }>(reports: readonly T[]): T[] {
  return reports.slice().sort((left, right) => reportOrder(right.reportNumber) - reportOrder(left.reportNumber))
}

function reportOrder(reportNumber: string): number {
  const value = Number(reportNumber.replace('#', ''))
  return Number.isFinite(value) ? value : 0
}

/** `#004 · 128K`, `#003 · 上下文被压缩后`, or the manual label. The size prefix is added by the client. */
export function historyLabel(entry: HistoryEntry, labels: HistoryLabels): string {
  const node = entry.trigger === 'compaction'
    ? labels.compaction
    : entry.trigger === 'manual'
      ? labels.manual
      : entry.trigger
  return `${entry.reportNumber} · ${node}`
}
