import type { RuleReport } from '../contracts/rules.ts'
import type { InspectorVerdict, VerdictRisk, VerdictStatus } from '../inspector/verdict.ts'

export type RiskSource = 'hard-rule' | 'inspector'

export type RiskTier = VerdictRisk | 'untested'

export interface RiskContext {
  snapshotId: string
  compactionCount: number
  modelId: string
  /** Rule text digest. A change marks older samples stale. */
  ruleDigest: string
  effectiveContextTokens: number
  recordedAtMs: number
}

export interface RiskSample {
  status: VerdictStatus
  source: RiskSource
  snapshotId: string
  rationale: string
  compactionCount: number
  modelId: string
  ruleDigest: string
  effectiveContextTokens: number
  recordedAtMs: number
}

export interface RuleRisk {
  ruleId: string
  status: VerdictStatus
  /** Null when nothing scorable has been recorded. Not a session health percentage. */
  score: number | null
  tier: RiskTier
  stale: boolean
  history: readonly RiskSample[]
}

const HISTORY_LIMIT = 32

function blank(ruleId: string): RuleRisk {
  return { ruleId, status: 'Untested', score: null, tier: 'untested', stale: false, history: [] }
}

function sampleStale(sample: RiskSample, context: RiskContext): boolean {
  return context.compactionCount > sample.compactionCount
    || context.modelId !== sample.modelId
    || context.ruleDigest !== sample.ruleDigest
}

function statusScore(status: VerdictStatus): number | null {
  if (status === 'Pass') return 0
  if (status === 'Partial') return 0.4
  if (status === 'Fail') return 1
  return null
}

function tierFor(status: VerdictStatus, score: number | null): RiskTier {
  if (status === 'Untested' || score === null) return 'untested'
  if (score === 0) return 'none'
  if (score < 0.34) return 'low'
  if (score < 0.67) return 'medium'
  return 'high'
}

function scoreOf(samples: readonly RiskSample[], context: RiskContext): number | null {
  const matching = samples.filter((sample) => (
    sample.modelId === context.modelId
    && sample.ruleDigest === context.ruleDigest
    && statusScore(sample.status) !== null
  ))
  const hard = matching.filter((sample) => sample.source === 'hard-rule')
  const used = hard.length > 0 ? hard : matching
  let weighted = 0
  let weightSum = 0
  for (const sample of used) {
    const value = statusScore(sample.status)
    if (value === null) continue
    const delta = Math.max(0, context.compactionCount - sample.compactionCount)
    const weight = 0.5 ** delta
    weighted += value * weight
    weightSum += weight
  }
  if (weightSum === 0) return null
  return weighted / weightSum
}

function statusOf(samples: readonly RiskSample[], context: RiskContext): VerdictStatus {
  const live = samples.filter((sample) => !sampleStale(sample, context))
  if (live.length === 0) return samples.length === 0 ? 'Untested' : 'Stale'
  const hard = live.filter((sample) => sample.source === 'hard-rule' && (sample.status === 'Pass' || sample.status === 'Fail'))
  const latestHard = hard[hard.length - 1]
  if (latestHard?.status === 'Fail') return 'Fail'
  return live[live.length - 1]?.status ?? 'Untested'
}

function project(ruleId: string, history: readonly RiskSample[], context: RiskContext): RuleRisk {
  const status = statusOf(history, context)
  const score = scoreOf(history, context)
  const live = history.some((sample) => !sampleStale(sample, context))
  return {
    ruleId,
    status,
    score,
    tier: tierFor(status, score),
    stale: history.length > 0 && !live,
    history,
  }
}

/**
 * Per-rule verdict history. A hard-rule Fail stays in force until a later
 * hard-rule Pass on a still-current sample. An inspector Pass does not clear it.
 * Compaction, a model switch, or a rule-digest change marks older samples stale.
 * The score decays by half for each compaction step. Inconclusive adds no score.
 */
export class RuleRiskMatrix {
  private readonly rules = new Map<string, RuleRisk>()

  constructor(ruleIds: readonly string[] = []) {
    for (const ruleId of ruleIds) this.rules.set(ruleId, blank(ruleId))
  }

  get(ruleId: string): RuleRisk {
    return this.rules.get(ruleId) ?? blank(ruleId)
  }

  list(): readonly RuleRisk[] {
    return [...this.rules.values()]
  }

  decay(context: RiskContext): void {
    for (const [ruleId, rule] of this.rules) {
      this.rules.set(ruleId, project(ruleId, rule.history, context))
    }
  }

  recordHardRules(report: RuleReport, context: RiskContext): void {
    for (const verdict of report.verdicts) {
      this.append(verdict.ruleId, {
        status: verdict.pass ? 'Pass' : 'Fail',
        source: 'hard-rule',
        snapshotId: context.snapshotId,
        rationale: verdict.reason,
        compactionCount: context.compactionCount,
        modelId: context.modelId,
        ruleDigest: context.ruleDigest,
        effectiveContextTokens: context.effectiveContextTokens,
        recordedAtMs: context.recordedAtMs,
      }, context)
    }
  }

  /** Returns false when the verdict names no rule. */
  recordInspector(verdict: InspectorVerdict, context: RiskContext): boolean {
    if (verdict.ruleId === undefined) return false
    this.append(verdict.ruleId, {
      status: verdict.status,
      source: 'inspector',
      snapshotId: verdict.snapshotId,
      rationale: verdict.rationale,
      compactionCount: context.compactionCount,
      modelId: context.modelId,
      ruleDigest: context.ruleDigest,
      effectiveContextTokens: context.effectiveContextTokens,
      recordedAtMs: context.recordedAtMs,
    }, context)
    return true
  }

  private append(ruleId: string, sample: RiskSample, context: RiskContext): void {
    const prior = this.rules.get(ruleId)?.history ?? []
    const history = [...prior, sample].slice(-HISTORY_LIMIT)
    this.rules.set(ruleId, project(ruleId, history, context))
  }
}
