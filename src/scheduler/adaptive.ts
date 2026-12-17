import type { HarnessConfig } from '../config.ts'
import type { RuleRisk, RiskTier } from '../risk/matrix.ts'
import type { VerdictStatus } from '../inspector/verdict.ts'

/** Why a rule was pulled ahead of the cold-start interval. */
export const ADAPTIVE_REASONS = ['recent-fail', 'high-risk', 'compaction-boost', 'stale'] as const

export type AdaptiveReason = (typeof ADAPTIVE_REASONS)[number]

export interface AdaptiveRulePick {
  ruleId: string
  reason: AdaptiveReason
  status: VerdictStatus
  tier: RiskTier
}

export interface AdaptivePlan {
  rules: readonly AdaptiveRulePick[]
  /** 1 keeps the configured interval. Below 1 checks sooner. Above 1 waits longer. */
  intervalScale: number
  /** True when a near-budget ratio defers non-urgent checks. A hard cap is separate. */
  throttled: boolean
}

const RANK: { [reason in AdaptiveReason]: number } = {
  'recent-fail': 0,
  'high-risk': 1,
  'compaction-boost': 2,
  stale: 3,
}

function classify(rule: RuleRisk, compactionBoost: boolean): AdaptiveRulePick | null {
  let reason: AdaptiveReason | null = null
  if (rule.status === 'Fail') reason = 'recent-fail'
  else if (rule.tier === 'high') reason = 'high-risk'
  else if (compactionBoost && rule.stale) reason = 'compaction-boost'
  else if (rule.stale) reason = 'stale'
  if (reason === null) return null
  return { ruleId: rule.ruleId, reason, status: rule.status, tier: rule.tier }
}

/**
 * Rank a few rules for the next check. A live fail comes first, then a high
 * tier, then a rule that went stale on this compaction, then other stale rules.
 */
export function selectAdaptiveRules(
  rules: readonly RuleRisk[],
  options: { compactionBoost: boolean, limit?: number } = { compactionBoost: false },
): readonly AdaptiveRulePick[] {
  const limit = options.limit ?? 3
  return rules
    .map((rule) => classify(rule, options.compactionBoost))
    .filter((pick): pick is AdaptiveRulePick => pick !== null)
    .sort((left, right) => RANK[left.reason] - RANK[right.reason] || left.ruleId.localeCompare(right.ruleId))
    .slice(0, limit)
}

function urgent(rules: readonly AdaptiveRulePick[]): boolean {
  return rules.some((rule) => rule.reason !== 'stale')
}

/**
 * Adaptive learning shortens the interval for an urgent rule and stretches it
 * when the measured extra-cost ratio is at least 80% of the configured cap
 * and nothing urgent is waiting. A ratio at or above the cap is a hard budget
 * block owned by `decideTrigger`, not this scale. A missing ratio does not throttle.
 */
export function planAdaptiveCheck(input: {
  rules: readonly RuleRisk[]
  config: HarnessConfig
  compactionBoost: boolean
  extraCostRatio: number | null
}): AdaptivePlan {
  if (!input.config.adaptiveLearning) return { rules: [], intervalScale: 1, throttled: false }
  const rules = selectAdaptiveRules(input.rules, { compactionBoost: input.compactionBoost })
  const cap = input.config.costBudget.maxExtraCostRatio
  const nearCap = cap !== undefined
    && input.extraCostRatio !== null
    && input.extraCostRatio >= cap * 0.8
    && input.extraCostRatio < cap
  if (nearCap && !urgent(rules)) return { rules, intervalScale: 2, throttled: true }
  if (urgent(rules)) return { rules, intervalScale: input.compactionBoost ? 0.25 : 0.5, throttled: false }
  return { rules, intervalScale: 1, throttled: false }
}
