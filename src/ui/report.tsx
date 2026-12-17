export interface ReportDetail {
  reportNumber: string
  status: string
  findings: readonly string[]
  conclusion: string
  recommendation: string
  pairs: readonly { question: string, answer: string }[]
  modelProvider?: string
  modelName?: string
  reasoningEffort?: string
  estimatedCostUsd?: number
  cacheHitRate?: number
  released?: boolean
  inspectorSessionId?: string
  probeSessionIds?: readonly string[]
}

export function modelConfigLine(detail: Pick<ReportDetail, 'modelProvider' | 'modelName' | 'reasoningEffort'>): string {
  const name = [detail.modelProvider, detail.modelName].filter((part) => part !== undefined && part.length > 0).join('/')
  if (name.length === 0) return ''
  return detail.reasoningEffort === undefined || detail.reasoningEffort.length === 0
    ? name
    : `${name} · ${detail.reasoningEffort}`
}

export function canOpenSessions(detail: Pick<ReportDetail, 'released'>): boolean {
  return detail.released === false
}
