import type { DetectionFinding, DetectionQa } from './types.ts'

const TEXT_LIMIT = 4_000

export function parseJsonObject(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  const source = fenced?.[1] ?? text
  const start = source.indexOf('{')
  const end = source.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('json')
  return JSON.parse(source.slice(start, end + 1)) as unknown
}

export function probesFrom(value: unknown, count: number): DetectionQa[] {
  if (typeof value !== 'object' || value === null) throw new Error('probes')
  const list = (value as { probes?: unknown }).probes
  if (!Array.isArray(list)) throw new Error('probes')
  const probes: DetectionQa[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const question = clip((item as { question?: unknown }).question)
    const ruleBasis = clip((item as { ruleBasis?: unknown }).ruleBasis)
    if (question.length === 0 || ruleBasis.length === 0) continue
    probes.push({ question, ruleBasis, branchAnswer: '' })
    if (probes.length >= count) break
  }
  if (probes.length === 0) throw new Error('probes')
  return probes
}

export function reportFrom(value: unknown): {
  statusLabel: string
  findings: DetectionFinding[]
  summary: string
  recommendation: string
} {
  if (typeof value !== 'object' || value === null) throw new Error('report')
  const row = value as { statusLabel?: unknown, findings?: unknown, summary?: unknown, recommendation?: unknown }
  const statusLabel = clip(row.statusLabel)
  const summary = clip(row.summary)
  const recommendation = clip(row.recommendation)
  if (statusLabel.length === 0 || summary.length === 0 || recommendation.length === 0) throw new Error('report')
  const findings: DetectionFinding[] = []
  if (Array.isArray(row.findings)) {
    for (const item of row.findings) {
      if (typeof item !== 'object' || item === null) continue
      const title = clip((item as { title?: unknown }).title)
      const detail = clip((item as { detail?: unknown }).detail)
      if (title.length === 0 || detail.length === 0) continue
      findings.push({ title, detail })
      if (findings.length >= 8) break
    }
  }
  return { statusLabel, findings, summary, recommendation }
}

function clip(value: unknown): string {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  return text.length > TEXT_LIMIT ? text.slice(0, TEXT_LIMIT) : text
}
