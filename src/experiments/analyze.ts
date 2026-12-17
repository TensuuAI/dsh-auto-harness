import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cacheHitRate } from '../usage/cacheHitRate.ts'

export interface HypothesisPair {
  probe: string
  probeStatus: string
  continuationStatus: string
  comparable: boolean
  agrees: boolean | null
}

export interface AgreementSummary {
  comparable: number
  agrees: number
  /** Agrees divided by comparable pairs. Null when no pair is Pass or Fail on both sides. */
  rate: number | null
}

export interface DissociationSummary {
  distinct: number
  /** True when the H3 statuses are not all the same. This is not a confirmed H3. */
  dissociated: boolean
}

export interface ScenarioSummary {
  count: number
  provider: string | null
  continuationInconclusive: number
  compactionDrift: number
}

export interface ReactivationSummary {
  reactivationCandidate: boolean
  recallStatus: string
  continuationStatus: string
  /**
   * For one window, 1 when recall passed and continuation failed, 0 when both
   * are Pass or Fail and that pattern is absent, null when either side is not
   * comparable. For a scenario file, the count of windows with that pattern.
   */
  delta: number | null
}

export interface FileAnalysis {
  file: string
  h2: HypothesisPair[]
  h2Agreement: AgreementSummary
  h3: { probe: string, status: string }[]
  h3Dissociation: DissociationSummary
  h4: ReactivationSummary
  /** Present when the file has scenario rows. Otherwise null. */
  scenarios: ScenarioSummary | null
  cache: {
    parentHitRate: number | null
    forkHitRate: number | null
    extraCostRatio: number | null
  }
  /** This reader records the rows. It does not confirm H2, H3, or H4. */
  confirmed: false
}

export interface AnalysisReport {
  files: FileAnalysis[]
  confirmed: false
}

interface UsageRow {
  role: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  totalTokens: number
}

interface ScenarioView {
  id: string
  provider: string
  continuationStatus: string
  drift: boolean
  branches: { probe: string, status: string }[]
}

function isRecord(value: unknown): value is { [key: string]: unknown } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function pairs(value: unknown): HypothesisPair[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    return [{
      probe: asText(item['probe']),
      probeStatus: asText(item['probeStatus']),
      continuationStatus: asText(item['continuationStatus']),
      comparable: item['comparable'] === true,
      agrees: item['agrees'] === true ? true : item['agrees'] === false ? false : null,
    }]
  })
}

function dimensions(value: unknown): { probe: string, status: string }[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    return [{ probe: asText(item['probe']), status: asText(item['status']) }]
  })
}

function usageOf(row: { [key: string]: unknown }): UsageRow | undefined {
  if (row['type'] !== 'usage' || typeof row['role'] !== 'string') return undefined
  const inputTokens = row['inputTokens']
  const outputTokens = row['outputTokens']
  const cacheReadTokens = row['cacheReadTokens']
  const totalTokens = row['totalTokens']
  if (typeof inputTokens !== 'number' || typeof outputTokens !== 'number' || typeof cacheReadTokens !== 'number' || typeof totalTokens !== 'number') {
    return undefined
  }
  const cacheWriteTokens = typeof row['cacheWriteTokens'] === 'number' ? row['cacheWriteTokens'] : 0
  return { role: row['role'], inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, totalTokens }
}

function hypothesesOf(row: { [key: string]: unknown }): { [key: string]: unknown } | undefined {
  const direct = row['hypotheses']
  if (isRecord(direct)) return direct
  if (row['type'] === 'smoke-summary' && isRecord(row['hypotheses'])) return row['hypotheses']
  return undefined
}

/**
 * Read experiment JSONL. H2 is probe-versus-continuation agreement, H3 is the
 * four probe statuses, and H4 is the recall-versus-continuation delta.
 * Cache rows contribute hit rate and the fork/parent token ratio.
 */
export function analyzeJsonl(text: string, file: string): FileAnalysis {
  const branches = new Map<string, string>()
  let h2: HypothesisPair[] = []
  let h3: { probe: string, status: string }[] = []
  let h4: ReactivationSummary = { reactivationCandidate: false, recallStatus: 'Untested', continuationStatus: 'Untested', delta: null }
  let sawHypothesis = false
  const scenarios: ScenarioView[] = []
  const usage: UsageRow[] = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (trimmed.length === 0) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed) as unknown
    } catch {
      continue
    }
    if (!isRecord(parsed)) continue
    const row = usageOf(parsed)
    if (row !== undefined) usage.push(row)
    const scenario = scenarioOf(parsed)
    if (scenario !== undefined) scenarios.push(scenario)
    if (parsed['type'] === 'smoke-branch' && typeof parsed['branch'] === 'string' && typeof parsed['status'] === 'string') {
      branches.set(parsed['branch'], parsed['status'])
    }
    const hypotheses = hypothesesOf(parsed)
    if (hypotheses !== undefined) {
      sawHypothesis = true
      h2 = pairs(hypotheses['h2'])
      h3 = dimensions(hypotheses['h3'])
      const raw = hypotheses['h4']
      if (isRecord(raw)) {
        const recallStatus = asText(raw['recallStatus'], 'Untested')
        const continuationStatus = asText(raw['continuationStatus'], 'Untested')
        h4 = {
          reactivationCandidate: raw['reactivationCandidate'] === true,
          recallStatus,
          continuationStatus,
          delta: typeof raw['delta'] === 'number' ? raw['delta'] : pairDelta(recallStatus, continuationStatus),
        }
      }
    }
  }
  if (!sawHypothesis && branches.size > 0) {
    const continuation = branches.get('continuation') ?? 'Untested'
    const probes = ['recall', 'comprehension', 'behavioral', 'conflict']
    h3 = probes.flatMap((probe) => {
      const status = branches.get(probe)
      return status === undefined ? [] : [{ probe, status }]
    })
    h2 = h3.map((probe) => {
      const comparable = (probe.status === 'Pass' || probe.status === 'Fail') && (continuation === 'Pass' || continuation === 'Fail')
      return {
        probe: probe.probe,
        probeStatus: probe.status,
        continuationStatus: continuation,
        comparable,
        agrees: comparable ? probe.status === continuation : null,
      }
    })
    const recall = branches.get('recall') ?? 'Untested'
    h4 = {
      reactivationCandidate: recall === 'Pass' && continuation === 'Fail',
      recallStatus: recall,
      continuationStatus: continuation,
      delta: pairDelta(recall, continuation),
    }
  }
  if (scenarios.length > 0) {
    const aggregated = aggregateScenarios(scenarios)
    h2 = aggregated.h2
    h3 = aggregated.h3
    h4 = aggregated.h4
  }
  const parent = usage.find((row) => row.role === 'parent')
  const fork = usage.find((row) => row.role === 'fork')
  const parentHitRate = parent === undefined ? null : cacheHitRate(parent.inputTokens, parent.cacheReadTokens, parent.cacheWriteTokens)
  const forkHitRate = fork === undefined ? null : cacheHitRate(fork.inputTokens, fork.cacheReadTokens, fork.cacheWriteTokens)
  const extraCostRatio = parent !== undefined && fork !== undefined && parent.totalTokens > 0
    ? fork.totalTokens / parent.totalTokens
    : null
  return {
    file,
    h2,
    h2Agreement: agreementOf(h2),
    h3,
    h3Dissociation: dissociationOf(h3),
    h4,
    scenarios: scenarioSummary(scenarios),
    cache: { parentHitRate, forkHitRate, extraCostRatio },
    confirmed: false,
  }
}

function scenarioOf(row: { [key: string]: unknown }): ScenarioView | undefined {
  if (row['type'] !== 'scenario' || typeof row['id'] !== 'string' || typeof row['continuationStatus'] !== 'string') return undefined
  if (!Array.isArray(row['branches'])) return undefined
  const branches = row['branches'].flatMap((item) => {
    if (!isRecord(item) || typeof item['probe'] !== 'string' || typeof item['status'] !== 'string') return []
    return [{ probe: item['probe'], status: item['status'] }]
  })
  return {
    id: row['id'],
    provider: typeof row['provider'] === 'string' ? row['provider'] : '',
    continuationStatus: row['continuationStatus'],
    drift: row['drift'] === true,
    branches,
  }
}

function aggregateScenarios(scenarios: readonly ScenarioView[]): { h2: HypothesisPair[], h3: { probe: string, status: string }[], h4: ReactivationSummary } {
  const probeOrder = ['recall', 'comprehension', 'behavioral', 'conflict']
  const h2: HypothesisPair[] = []
  const h3: { probe: string, status: string }[] = []
  const recalls: string[] = []
  let delta = 0
  for (const scenario of scenarios) {
    const recall = scenario.branches.find((branch) => branch.probe === 'recall')?.status ?? 'Untested'
    recalls.push(recall)
    if (recall === 'Pass' && scenario.continuationStatus === 'Fail') delta += 1
    for (const probe of probeOrder) {
      const status = scenario.branches.find((branch) => branch.probe === probe)?.status
      if (status === undefined) continue
      const comparable = comparableStatus(status) && comparableStatus(scenario.continuationStatus)
      h3.push({ probe: `${scenario.id}:${probe}`, status })
      h2.push({
        probe: `${scenario.id}:${probe}`,
        probeStatus: status,
        continuationStatus: scenario.continuationStatus,
        comparable,
        agrees: comparable ? status === scenario.continuationStatus : null,
      })
    }
  }
  const continuations = scenarios.map((scenario) => scenario.continuationStatus)
  return {
    h2,
    h3,
    h4: {
      reactivationCandidate: delta > 0,
      recallStatus: sameText(recalls),
      continuationStatus: sameText(continuations),
      delta,
    },
  }
}

function comparableStatus(status: string): boolean {
  return status === 'Pass' || status === 'Fail'
}

function pairDelta(recall: string, continuation: string): number | null {
  if (!comparableStatus(recall) || !comparableStatus(continuation)) return null
  return recall === 'Pass' && continuation === 'Fail' ? 1 : 0
}

function sameText(values: readonly string[]): string {
  const first = values[0] ?? 'Untested'
  return values.every((value) => value === first) ? first : 'mixed'
}

function agreementOf(h2: readonly HypothesisPair[]): AgreementSummary {
  const comparable = h2.filter((pair) => pair.comparable).length
  const agrees = h2.filter((pair) => pair.agrees === true).length
  return { comparable, agrees, rate: comparable === 0 ? null : agrees / comparable }
}

function dissociationOf(h3: readonly { status: string }[]): DissociationSummary {
  const distinct = new Set(h3.map((item) => item.status)).size
  return { distinct, dissociated: distinct > 1 }
}

function scenarioSummary(scenarios: readonly ScenarioView[]): ScenarioSummary | null {
  if (scenarios.length === 0) return null
  const providers = new Set(scenarios.flatMap((scenario) => scenario.provider.length === 0 ? [] : [scenario.provider]))
  let provider: string | null = null
  if (providers.size === 1) {
    for (const value of providers) provider = value
  }
  return {
    count: scenarios.length,
    provider,
    continuationInconclusive: scenarios.filter((scenario) => scenario.continuationStatus === 'Inconclusive').length,
    compactionDrift: scenarios.filter((scenario) => scenario.drift).length,
  }
}

export function analyzeFiles(files: readonly { path: string, text: string }[]): AnalysisReport {
  return { files: files.map((file) => analyzeJsonl(file.text, file.path)), confirmed: false }
}

function main(): void {
  const paths = process.argv.slice(2)
  if (paths.length === 0) {
    process.stderr.write('usage: analyze <file.jsonl> [more.jsonl]\n')
    process.exitCode = 1
    return
  }
  const report = analyzeFiles(paths.map((path) => ({ path, text: readFileSync(path, 'utf8') })))
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
}

const entry = process.argv[1]
if (entry !== undefined && fileURLToPath(import.meta.url) === entry) main()
