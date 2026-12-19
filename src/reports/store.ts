import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { sanitizeDetectionReports } from './sanitize.ts'
import type { DetectionUsage } from './cost.ts'
import type { DetectionExperiment, DetectionQa, DetectionReport, PricingSource } from './types.ts'
import { redactText } from './redact.ts'

const STORE_VERSION = 2
const HISTORY_LIMIT = 32

interface FiredRow {
  sessionId: string
  nodes: string[]
  compaction: number | null
  baseline: number
  pending?: boolean
  initialize?: boolean
}

interface SpendRow extends DetectionUsage {
  sessionId: string
  counts: { manual: number, compaction: number, size: number }
}

interface StoreFile {
  v: number
  reports: DetectionReport[]
  fired: FiredRow[]
  spent: SpendRow[]
  issued: number
}

/**
 * Bounded report history beside the profile status file.
 * The file is mode 600. It keeps probe Q&A and the report, not the primary transcript.
 */
export class ReportStore {
  private reports: DetectionReport[] = []
  private fired: FiredRow[] = []
  private spent: SpendRow[] = []
  /** Highest report number handed out, including a check that has not been saved yet. */
  private issued = 0
  /** A file that could not be read is left on disk. Later saves must not replace it. */
  private preserveFile = false
  private loadErrorText: string | undefined
  private readonly path: string | undefined

  constructor(path?: string) {
    this.path = path
    if (path !== undefined) this.load(path)
  }

  /** Set when the file on disk could not be read. Empty when there is no file yet, or it loaded. */
  loadError(): string | undefined {
    return this.loadErrorText
  }

  list(): DetectionReport[] {
    return this.reports.map((report) => structuredClone(report))
  }

  nextNumber(): string {
    return `#${String(this.peekMax() + 1).padStart(3, '0')}`
  }

  /** Take the next report number now, so two overlapping checks do not share one. */
  reserveNumber(): string {
    const number = this.nextNumber()
    this.issued = Number(number.replace('#', ''))
    return number
  }

  append(report: DetectionReport, complete = true): void {
    const stored = redactReport(report)
    const { sessionId, triggerNode, compactionCount } = stored
    this.reports.push(stored)
    this.issued = Math.max(this.issued, Number(stored.reportNumber.replace('#', '')) || 0)
    const spent = this.recordUsage(sessionId, stored.metrics, complete)
    spent.counts[triggerNode === 'manual' || triggerNode === 'compaction' ? triggerNode : 'size']++
    if (triggerNode !== 'manual') {
      const row = this.ensure(sessionId)
      if (row.compaction === null) row.compaction = compactionCount
      if (row.compaction === compactionCount) {
        if (triggerNode === 'compaction') row.pending = false
        else if (!row.nodes.includes(triggerNode)) row.nodes.push(triggerNode)
      }
    }
    const history = this.reports.filter(item => item.sessionId === sessionId)
    if (history.length > HISTORY_LIMIT) this.reports.splice(this.reports.indexOf(history[0]!), 1)
    this.save()
  }

  /** Drop reports whose createdAt is older than the cutoff. Undated reports stay. */
  pruneOlderThan(cutoffMs: number): number {
    const kept = this.reports.filter((report) => {
      const at = Date.parse(report.createdAt)
      return !Number.isFinite(at) || at >= cutoffMs
    })
    const removed = this.reports.length - kept.length
    if (removed === 0) return 0
    this.reports = kept
    this.save()
    return removed
  }

  firedNodes(sessionId: string): string[] {
    return [...(this.row(sessionId)?.nodes ?? [])]
  }

  markNode(sessionId: string, node: string): void {
    if (node === 'manual' || node === 'compaction') return
    const row = this.ensure(sessionId)
    if (!row.nodes.includes(node)) row.nodes.push(node)
    this.save()
  }

  observeCycle(sessionId: string, count: number, tokens: number, detect: boolean) {
    const row = this.ensure(sessionId)
    if (row.compaction !== null && count < row.compaction) return undefined
    if (row.compaction !== count || row.initialize) {
      const advanced = row.compaction !== null && row.compaction < count
      if (advanced) row.nodes = []
      row.baseline = advanced || row.initialize ? tokens : 0
      row.pending = advanced && detect
      row.compaction = count
      delete row.initialize
      this.save()
    } else if (row.pending && !detect) {
      row.pending = false
      this.save()
    }
    return { baseline: row.baseline, pending: row.pending === true, nodes: [...row.nodes] }
  }

  compactionEdge(sessionId: string, summaryCount: number): boolean {
    const row = this.ensure(sessionId)
    if (row.compaction === null) {
      row.compaction = summaryCount
      this.save()
      return false
    }
    return summaryCount > row.compaction || (summaryCount === row.compaction && row.pending === true)
  }

  /** Remember a compaction count only after the check for it has been saved. */
  commitCompaction(sessionId: string, summaryCount: number): void {
    const row = this.ensure(sessionId)
    if (row.compaction !== null && summaryCount < row.compaction) return
    if (row.compaction !== summaryCount) {
      row.nodes = []
      row.baseline = 0
    }
    row.pending = false
    row.compaction = summaryCount
    this.save()
  }

  spentExtraTokens(sessionId: string): number {
    return this.spent.find((row) => row.sessionId === sessionId)?.extraTokens ?? 0
  }

  detectionUsage(sessionId: string): DetectionUsage {
    const { extraTokens, totalTokens, estimatedCostUsd, complete } = this.spent.find(row => row.sessionId === sessionId) ?? emptySpend(sessionId)
    return { extraTokens, totalTokens, estimatedCostUsd, complete }
  }

  counts(sessionId: string): SpendRow['counts'] {
    return { ...(this.spent.find(row => row.sessionId === sessionId) ?? emptySpend(sessionId)).counts }
  }

  recordFailure(sessionId: string, metrics: DetectionReport['metrics'], complete: boolean): void {
    this.recordUsage(sessionId, metrics, complete)
    this.save()
  }

  /** Session totals that stay after reports are trimmed or deleted. */
  spentBySession(): Record<string, number> {
    const totals: Record<string, number> = {}
    for (const row of this.spent) totals[row.sessionId] = row.extraTokens
    return totals
  }

  private row(sessionId: string): FiredRow | undefined {
    return this.fired.find((item) => item.sessionId === sessionId)
  }

  private ensure(sessionId: string): FiredRow {
    const found = this.row(sessionId)
    if (found !== undefined) return found
    const created = { sessionId, nodes: [], compaction: null, baseline: 0 }
    this.fired.push(created)
    return created
  }

  private peekMax(): number {
    let max = this.issued
    for (const report of this.reports) {
      const value = Number(report.reportNumber.replace('#', ''))
      if (Number.isFinite(value)) max = Math.max(max, value)
    }
    return max
  }

  private recordUsage(sessionId: string, metrics: DetectionReport['metrics'], complete: boolean): SpendRow {
    const found = this.spent.find(row => row.sessionId === sessionId)
    const row = found ?? emptySpend(sessionId)
    Object.assign(row, withDetection(row, metrics, complete))
    if (!found) this.spent.push(row)
    return row
  }

  private load(path: string): void {
    let raw: string
    try {
      raw = readFileSync(path, 'utf8')
    } catch (error) {
      const code = (error as { code?: unknown }).code
      if (code === 'ENOENT') return
      this.keepUnreadable()
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw) as unknown
    } catch {
      this.keepUnreadable()
      return
    }
    const file = fileFrom(parsed)
    if (file === undefined) {
      this.keepUnreadable()
      return
    }
    this.reports = file.reports
    this.issued = file.issued
    this.fired = file.fired
    this.spent = file.spent
    if (file.v === 1) this.save()
  }

  private keepUnreadable(): void {
    this.preserveFile = true
    this.loadErrorText = 'unreadable'
    this.reports = []
    this.fired = []
    this.spent = []
  }

  private save(): void {
    if (this.path === undefined || this.preserveFile) return
    try {
      const directory = dirname(this.path)
      mkdirSync(directory, { recursive: true })
      const temporary = `${this.path}.${String(process.pid)}.tmp`
      const body: StoreFile = { v: STORE_VERSION, issued: this.issued, reports: this.reports, fired: this.fired, spent: this.spent }
      writeFileSync(temporary, `${JSON.stringify(body)}\n`, { mode: 0o600 })
      renameSync(temporary, this.path)
      chmodSync(this.path, 0o600)
    } catch {
      // A missed write must not stop the session. The previous file stays.
    }
  }
}

function redactReport(report: DetectionReport): DetectionReport {
  return {
    reportNumber: report.reportNumber,
    sessionId: report.sessionId,
    createdAt: report.createdAt,
    statusLabel: redactText(report.statusLabel, 80),
    triggerNode: redactText(report.triggerNode, 40),
    compactionCount: report.compactionCount,
    probeCount: report.probeCount,
    qaPairs: report.qaPairs.flatMap((pair) => {
      const stored = qaPairFrom(pair, true)
      return stored === undefined ? [] : [stored]
    }),
    findings: report.findings.map((finding) => ({
      title: redactText(finding.title, 200),
      detail: redactText(finding.detail),
    })),
    summary: redactText(report.summary),
    recommendation: redactText(report.recommendation),
    metrics: report.metrics,
    ...linkFields(report),
  }
}

function fileFrom(value: unknown): StoreFile | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const body = value as { v?: unknown, reports?: unknown, fired?: unknown, spent?: unknown, issued?: unknown }
  if ((body.v !== STORE_VERSION && body.v !== 1) || !Array.isArray(body.reports)) return undefined
  const history = body.reports.flatMap((item) => {
    const report = reportFrom(item)
    return report === undefined ? [] : [report]
  })
  const reports = body.v === 1 ? sanitizeDetectionReports(history).reports : history
  const fired = Array.isArray(body.fired) ? body.fired.flatMap((item) => {
    const row = firedFrom(item)
    return row === undefined ? [] : [row]
  }) : []
  const spent = spentFrom(body.spent, reports, body.v === 1)
  const issued = reports.reduce((n, report) => Math.max(n, whole(Number(report.reportNumber.slice(1)))), whole(body.issued))
  if (body.v === 1) {
    for (const report of reports) {
      report.metrics.extraUncachedTokenRatio = null
      report.metrics.estimatedCostRatio = null
    }
    for (const { sessionId } of spent) {
      if (!fired.some(row => row.sessionId === sessionId)) fired.push({ sessionId, compaction: null, nodes: [], baseline: 0 })
    }
    for (const row of fired) {
      const usage = spent.find(item => item.sessionId === row.sessionId)
      if (usage) usage.counts.size = Math.max(usage.counts.size, new Set(row.nodes).size)
      const current = reports.filter(report => report.sessionId === row.sessionId && report.compactionCount === row.compaction)
      if (row.compaction !== 0) row.nodes = row.nodes.filter(node => current.some(report => report.triggerNode === node))
      const baseline = current.find(report => report.triggerNode === 'compaction')?.contextTokens
      if (baseline !== undefined) row.baseline = baseline
      else if (row.compaction !== 0) row.initialize = true
    }
  }
  const retained = new Map<string, number>()
  const bounded = reports.reverse().filter(({ sessionId }) => {
    const count = retained.get(sessionId) ?? 0
    retained.set(sessionId, count + 1)
    return count < HISTORY_LIMIT
  }).reverse()
  return { v: body.v, reports: bounded, fired, spent, issued }
}

function reportFrom(value: unknown): DetectionReport | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<DetectionReport>
  if (typeof row.reportNumber !== 'string' || typeof row.sessionId !== 'string') return undefined
  if (typeof row.createdAt !== 'string' || typeof row.statusLabel !== 'string') return undefined
  if (typeof row.triggerNode !== 'string' || typeof row.summary !== 'string') return undefined
  if (typeof row.recommendation !== 'string' || !Array.isArray(row.qaPairs)) return undefined
  const metrics = metricsFrom(row.metrics)
  if (metrics === undefined) return undefined
  const qaPairs = row.qaPairs.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return []
    const pair = qaPairFrom(item as Partial<DetectionQa>, false)
    return pair === undefined ? [] : [pair]
  }).slice(0, 8)
  const findings = Array.isArray(row.findings) ? row.findings.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return []
    const finding = item as Partial<DetectionReport['findings'][number]>
    if (typeof finding.title !== 'string' || typeof finding.detail !== 'string') return []
    return [{ title: finding.title, detail: finding.detail }]
  }).slice(0, 8) : []
  return {
    reportNumber: row.reportNumber,
    sessionId: row.sessionId,
    createdAt: row.createdAt,
    statusLabel: row.statusLabel,
    triggerNode: row.triggerNode,
    compactionCount: typeof row.compactionCount === 'number' ? row.compactionCount : 0,
    probeCount: qaPairs.length,
    qaPairs,
    findings,
    summary: row.summary,
    recommendation: row.recommendation,
    metrics,
    ...linkFields(row),
  }
}

function linkFields(row: Partial<DetectionReport>): Partial<DetectionReport> {
  const extra: Partial<DetectionReport> = {}
  if (row.retention === 'temporary' || row.retention === 'debug' || row.retention === 'research') extra.retention = row.retention
  if (typeof row.released === 'boolean') extra.released = row.released
  if (typeof row.inspectorSessionId === 'string' && row.inspectorSessionId.length > 0) extra.inspectorSessionId = row.inspectorSessionId
  if (Array.isArray(row.probeSessionIds)) {
    extra.probeSessionIds = row.probeSessionIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 8)
  }
  if (row.probeTemplate === 'standard' || row.probeTemplate === 'lightweight' || row.probeTemplate === 'strict') {
    extra.probeTemplate = row.probeTemplate
  }
  if (typeof row.modelProvider === 'string' && row.modelProvider.length > 0) extra.modelProvider = redactText(row.modelProvider, 80)
  if (typeof row.modelName === 'string' && row.modelName.length > 0) extra.modelName = redactText(row.modelName, 80)
  if (typeof row.reasoningEffort === 'string' && row.reasoningEffort.length > 0) extra.reasoningEffort = redactText(row.reasoningEffort, 40)
  if (typeof row.inspectorModelProvider === 'string' && row.inspectorModelProvider.length > 0) {
    extra.inspectorModelProvider = redactText(row.inspectorModelProvider, 80)
  }
  if (typeof row.inspectorModelName === 'string' && row.inspectorModelName.length > 0) {
    extra.inspectorModelName = redactText(row.inspectorModelName, 80)
  }
  if (typeof row.inspectorReasoningEffort === 'string' && row.inspectorReasoningEffort.length > 0) {
    extra.inspectorReasoningEffort = redactText(row.inspectorReasoningEffort, 40)
  }
  if (typeof row.contextTokens === 'number' && Number.isFinite(row.contextTokens)) extra.contextTokens = row.contextTokens
  if (typeof row.checkpointSeq === 'number' && Number.isSafeInteger(row.checkpointSeq) && row.checkpointSeq >= 0) {
    extra.checkpointSeq = row.checkpointSeq
  }
  const cut = checkpointCutFrom(row.checkpointCut)
  if (cut !== undefined) extra.checkpointCut = cut
  if (typeof row.snapshotTimingNote === 'string' && row.snapshotTimingNote.length > 0) {
    extra.snapshotTimingNote = redactText(row.snapshotTimingNote)
  }
  const prompts = promptsFrom(row.prompts)
  if (prompts !== undefined) extra.prompts = prompts
  const branchInput = branchInputFrom(row.branchInput)
  if (branchInput !== undefined) extra.branchInput = branchInput
  const experiment = experimentFrom(row.experiment)
  if (experiment !== undefined) extra.experiment = experiment
  return extra
}

function qaPairFrom(pair: Partial<DetectionQa>, redact: boolean): DetectionQa | undefined {
  if (typeof pair.question !== 'string' || typeof pair.branchAnswer !== 'string' || typeof pair.ruleBasis !== 'string') return undefined
  const extra: Partial<DetectionQa> = {}
  if (typeof pair.startedAt === 'string' && pair.startedAt.length > 0) extra.startedAt = pair.startedAt
  if (typeof pair.startOffsetMs === 'number' && Number.isFinite(pair.startOffsetMs) && pair.startOffsetMs >= 0) {
    extra.startOffsetMs = pair.startOffsetMs
  }
  if (typeof pair.inheritedEventCount === 'number' && Number.isSafeInteger(pair.inheritedEventCount) && pair.inheritedEventCount >= 0) {
    extra.inheritedEventCount = pair.inheritedEventCount
  }
  return {
    question: redact ? redactText(pair.question) : pair.question,
    branchAnswer: redact ? redactText(pair.branchAnswer) : pair.branchAnswer,
    ruleBasis: redact ? redactText(pair.ruleBasis) : pair.ruleBasis,
    ...extra,
  }
}

const PROMPT_TEXT_LIMIT = 24_000

function checkpointCutFrom(value: unknown): DetectionReport['checkpointCut'] | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as { kind?: unknown, atSeq?: unknown }
  if (row.kind !== 'exact') return undefined
  if (typeof row.atSeq !== 'number' || !Number.isSafeInteger(row.atSeq) || row.atSeq < 0) return undefined
  return { kind: 'exact', atSeq: row.atSeq }
}

function promptsFrom(value: unknown): DetectionReport['prompts'] | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as { version?: unknown, probe?: unknown, report?: unknown }
  if (typeof row.version !== 'string' || row.version.length === 0 || row.version.length > 80) return undefined
  if (typeof row.probe !== 'string' || row.probe.length === 0) return undefined
  if (typeof row.report !== 'string' || row.report.length === 0) return undefined
  return {
    version: row.version,
    probe: redactText(row.probe, PROMPT_TEXT_LIMIT),
    report: redactText(row.report, PROMPT_TEXT_LIMIT),
  }
}

function branchInputFrom(value: unknown): DetectionReport['branchInput'] | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as {
    systemPromptMatch?: unknown
    toolsMatch?: unknown
    inputEqual?: unknown
    differences?: unknown
    checkpointSeq?: unknown
  }
  if (typeof row.systemPromptMatch !== 'boolean' || typeof row.toolsMatch !== 'boolean') return undefined
  if (row.inputEqual !== false) return undefined
  if (!Array.isArray(row.differences)) return undefined
  const differences: { path: 'systemPrompt' | 'tools', detail: string }[] = []
  for (const item of row.differences.slice(0, 8)) {
    if (typeof item !== 'object' || item === null) continue
    const diff = item as { path?: unknown, detail?: unknown }
    if (diff.path !== 'systemPrompt' && diff.path !== 'tools') continue
    if (typeof diff.detail !== 'string' || diff.detail.length === 0) continue
    differences.push({ path: diff.path, detail: redactText(diff.detail, 800) })
  }
  return {
    systemPromptMatch: row.systemPromptMatch,
    toolsMatch: row.toolsMatch,
    inputEqual: false,
    differences,
    ...typeof row.checkpointSeq === 'number' && Number.isSafeInteger(row.checkpointSeq) && row.checkpointSeq >= 0
      ? { checkpointSeq: row.checkpointSeq }
      : {},
  }
}

function experimentFrom(value: unknown): DetectionExperiment | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<DetectionExperiment>
  if (row.retention !== 'research' || typeof row.snapshotId !== 'string') return undefined
  if (typeof row.inspectorSessionId !== 'string' || !Array.isArray(row.probeSessionIds)) return undefined
  if (typeof row.inspectorModel !== 'string' || typeof row.inspectorReasoningEffort !== 'string') return undefined
  if (typeof row.probeCount !== 'number') return undefined
  return {
    retention: 'research',
    snapshotId: redactText(row.snapshotId, 80),
    inspectorSessionId: row.inspectorSessionId,
    probeSessionIds: row.probeSessionIds.filter((id): id is string => typeof id === 'string').slice(0, 8),
    inspectorModel: redactText(row.inspectorModel, 120),
    inspectorReasoningEffort: redactText(row.inspectorReasoningEffort, 40),
    probeCount: row.probeCount,
  }
}

function metricsFrom(value: unknown): DetectionReport['metrics'] | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<DetectionReport['metrics']>
  if (typeof row.inputTokens !== 'number' || typeof row.outputTokens !== 'number') return undefined
  if (typeof row.cacheReadTokens !== 'number' || typeof row.extraTokens !== 'number') return undefined
  if (row.estimatedCostUsd !== undefined && row.estimatedCostUsd !== null && typeof row.estimatedCostUsd !== 'number') return undefined
  if (typeof row.latencyMs !== 'number') return undefined
  const rate = row.branchCacheHitRate
  if (rate !== null && typeof rate !== 'number') return undefined
  const metrics: DetectionReport['metrics'] = {
    branchCacheHitRate: rate ?? null,
    inputTokens: row.inputTokens,
    cacheReadTokens: row.cacheReadTokens,
    outputTokens: row.outputTokens,
    extraTokens: row.extraTokens,
    estimatedCostUsd: typeof row.estimatedCostUsd === 'number' ? row.estimatedCostUsd : null,
    latencyMs: row.latencyMs,
  }
  const uncached = optionalMetric(row.extraUncachedTokenRatio)
  if (uncached !== undefined) metrics.extraUncachedTokenRatio = uncached
  const costRatio = optionalMetric(row.estimatedCostRatio)
  if (costRatio !== undefined) metrics.estimatedCostRatio = costRatio
  const source = pricingSourceFrom(row.pricingSource)
  if (source !== undefined) metrics.pricingSource = source
  if (typeof row.pricingRoute === 'string' && row.pricingRoute.length > 0) metrics.pricingRoute = redactText(row.pricingRoute, 160)
  if (typeof row.pricingInputUsdPerToken === 'number' && Number.isFinite(row.pricingInputUsdPerToken) && row.pricingInputUsdPerToken >= 0) {
    metrics.pricingInputUsdPerToken = row.pricingInputUsdPerToken
  }
  return metrics
}

function optionalMetric(value: unknown): number | null | undefined {
  if (value === null) return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return undefined
}

function pricingSourceFrom(value: unknown): PricingSource | undefined {
  if (value === 'model-info' || value === 'published-fallback' || value === 'mixed' || value === 'unknown') return value
  return undefined
}

function whole(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

function emptySpend(sessionId: string): SpendRow {
  return { sessionId, extraTokens: 0, totalTokens: 0, estimatedCostUsd: 0, complete: true, counts: { manual: 0, compaction: 0, size: 0 } }
}

export function withDetection(before: DetectionUsage, metrics: DetectionReport['metrics'], complete: boolean): DetectionUsage {
  return {
    extraTokens: before.extraTokens + whole(metrics.extraTokens),
    totalTokens: !complete || before.totalTokens === null ? null : before.totalTokens + whole(metrics.extraTokens) + whole(metrics.cacheReadTokens),
    estimatedCostUsd: !complete || before.estimatedCostUsd === null || metrics.estimatedCostUsd === null ? null : before.estimatedCostUsd + metrics.estimatedCostUsd,
    complete: before.complete && complete,
  }
}

function spentFrom(value: unknown, reports: readonly DetectionReport[], legacy: boolean): SpendRow[] {
  const rows = new Map<string, SpendRow>()
  for (const report of reports) {
    const { sessionId, triggerNode } = report
    const row = rows.get(sessionId) ?? emptySpend(sessionId)
    Object.assign(row, withDetection(row, report.metrics, true))
    row.counts[triggerNode === 'manual' || triggerNode === 'compaction' ? triggerNode : 'size']++
    rows.set(sessionId, row)
  }
  for (const item of Array.isArray(value) ? value : []) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as Partial<SpendRow>
    if (!entry.sessionId || typeof entry.sessionId !== 'string' || whole(entry.extraTokens) !== entry.extraTokens) continue
    const row = rows.get(entry.sessionId) ?? emptySpend(entry.sessionId)
    if (!legacy) {
      row.totalTokens = whole(entry.totalTokens) === entry.totalTokens ? entry.totalTokens : null
      row.estimatedCostUsd = optionalMetric(entry.estimatedCostUsd) ?? null
      row.complete = entry.complete === true
      row.counts = { manual: whole(entry.counts?.manual), compaction: whole(entry.counts?.compaction), size: whole(entry.counts?.size) }
    } else if (entry.extraTokens !== row.extraTokens) {
      row.totalTokens = null
      row.estimatedCostUsd = null
    }
    row.extraTokens = entry.extraTokens
    rows.set(entry.sessionId, row)
  }
  return [...rows.values()]
}

function firedFrom(value: unknown): FiredRow | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<FiredRow>
  if (typeof row.sessionId !== 'string' || !Array.isArray(row.nodes)) return undefined
  const nodes = row.nodes.filter((item): item is string => typeof item === 'string')
  const compaction = whole(row.compaction) === row.compaction ? row.compaction : null
  return { sessionId: row.sessionId, nodes, compaction, baseline: whole(row.baseline), pending: row.pending === true, initialize: row.initialize === true }
}
