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

export interface FileAnalysis {
  file: string
  h2: HypothesisPair[]
  h3: { probe: string, status: string }[]
  h4: { reactivationCandidate: boolean, recallStatus: string, continuationStatus: string }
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
  let h4 = { reactivationCandidate: false, recallStatus: 'Untested', continuationStatus: 'Untested' }
  let sawHypothesis = false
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
        h4 = {
          reactivationCandidate: raw['reactivationCandidate'] === true,
          recallStatus: asText(raw['recallStatus'], 'Untested'),
          continuationStatus: asText(raw['continuationStatus'], 'Untested'),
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
    }
  }
  const parent = usage.find((row) => row.role === 'parent')
  const fork = usage.find((row) => row.role === 'fork')
  const parentHitRate = parent === undefined ? null : cacheHitRate(parent.inputTokens, parent.cacheReadTokens, parent.cacheWriteTokens)
  const forkHitRate = fork === undefined ? null : cacheHitRate(fork.inputTokens, fork.cacheReadTokens, fork.cacheWriteTokens)
  const extraCostRatio = parent !== undefined && fork !== undefined && parent.totalTokens > 0
    ? fork.totalTokens / parent.totalTokens
    : null
  return { file, h2, h3, h4, cache: { parentHitRate, forkHitRate, extraCostRatio }, confirmed: false }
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
