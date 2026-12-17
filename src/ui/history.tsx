export interface HistoryLabels {
  compaction: string
  manual: string
}

export interface HistoryEntry {
  reportNumber: string
  trigger: string
}

/** `#004 · 128K`, `#003 · 压缩后`, or the manual label. */
export function historyLabel(entry: HistoryEntry, labels: HistoryLabels): string {
  const node = entry.trigger === 'compaction'
    ? labels.compaction
    : entry.trigger === 'manual'
      ? labels.manual
      : entry.trigger
  return `${entry.reportNumber} · ${node}`
}
