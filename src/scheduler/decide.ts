import { ContractError } from '../contracts/json.ts'
import type { HarnessConfig } from '../config.ts'
import type { RuleRisk } from '../risk/matrix.ts'
import { planAdaptiveCheck, type AdaptivePlan, type AdaptiveRulePick } from './adaptive.ts'

/** Cold-start triggers, fixed every-turn and tool-call checks, plus risk-adaptive when smart probes are on. */
export const TRIGGER_KINDS = ['every-turn', 'token-interval', 'compaction-event', 'tool-call', 'random-sampling', 'manual', 'risk-adaptive'] as const

export type TriggerKind = (typeof TRIGGER_KINDS)[number]

export const GUARD_REASONS = ['disabled', 'cooldown', 'budget', 'concurrency', 'policy'] as const

export type GuardReason = (typeof GUARD_REASONS)[number]

export interface SchedulerState {
  lastFireAtMs: number | null
  /** Effective-context tokens at the last token-interval fire. */
  lastIntervalTokens: number
  lastCompactionCount: number
  /** A sticky compactionEvent at this count has already been consumed. */
  compactionLatched: boolean
}

export interface SchedulerObservation {
  snapshotId: string
  /** Current effective context. This is the token-interval counter. */
  effectiveContextTokens: number
  /** Cumulative processed tokens. Recorded, and not the interval. */
  cumulativeTokens: number
  /** Tokens added since the last compaction. Recorded, and not the interval. */
  tokensSinceCompaction: number
  turn: number
  compactionCount: number
  /** True on the observation that just saw a compaction. */
  compactionEvent: boolean
  manual: boolean
  /** True when this turn already contains a high-risk tool call. The check does not block the tool. */
  highRiskTool?: boolean
  /** Deterministic sample in [0, 1). The scheduler does not draw its own. */
  sample: number
  nowMs: number
  /** Null when the run has no measured extra-cost ratio. */
  extraCostRatio: number | null
  inspectorCalls: number
  inFlightChecks: number
  /** Per-rule risk used only when adaptive learning is on. */
  rules?: readonly RuleRisk[]
}

export interface SuppressedTrigger {
  kind: TriggerKind
  guard: GuardReason
}

export interface TriggerDecision {
  fire: boolean
  kind: TriggerKind | null
  candidates: readonly TriggerKind[]
  suppressed: readonly SuppressedTrigger[]
  snapshotId: string
  effectiveContextTokens: number
  cumulativeTokens: number
  tokensSinceCompaction: number
  turn: number
  cooldownUntilMs: number | null
  selectedRules: readonly AdaptiveRulePick[]
  intervalScale: number
  throttled: boolean
}

export interface SchedulerOptions {
  config: HarnessConfig
  /** Automatic triggers wait this long after a fire. Manual does not. */
  cooldownMs: number
}

const PRIORITY: readonly TriggerKind[] = [
  'manual',
  'tool-call',
  'every-turn',
  'risk-adaptive',
  'compaction-event',
  'token-interval',
  'random-sampling',
]

export function initialSchedulerState(): SchedulerState {
  return {
    lastFireAtMs: null,
    lastIntervalTokens: 0,
    lastCompactionCount: 0,
    compactionLatched: false,
  }
}

function nonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new ContractError(`${label} must be non-negative`)
}

function budgetBlocked(config: HarnessConfig, observation: SchedulerObservation): boolean {
  const ratio = config.costBudget.maxExtraCostRatio
  if (ratio !== undefined && observation.extraCostRatio !== null && observation.extraCostRatio >= ratio) return true
  const calls = config.costBudget.maxInspectorCalls
  if (calls !== undefined && observation.inspectorCalls >= calls) return true
  return false
}

function guardFor(
  kind: TriggerKind,
  config: HarnessConfig,
  observation: SchedulerObservation,
  state: SchedulerState,
  cooldownMs: number,
  plan: AdaptivePlan,
): GuardReason | null {
  if (!config.enabled) return 'disabled'
  if (observation.inFlightChecks >= config.maxConcurrency) return 'concurrency'
  // A hand-started check is not a budget or quota decision. Automatic triggers still stop.
  if (kind !== 'manual' && budgetBlocked(config, observation)) return 'budget'
  if (plan.throttled && (kind === 'token-interval' || kind === 'random-sampling')) return 'budget'
  const cooling = state.lastFireAtMs !== null && observation.nowMs < state.lastFireAtMs + cooldownMs
  const skipsCooldown = kind === 'manual' || kind === 'every-turn' || kind === 'tool-call'
  if (!skipsCooldown && cooling) return 'cooldown'
  if (kind === 'compaction-event' && !config.initialDetectionPolicy.compaction) return 'policy'
  if (kind === 'random-sampling' && !config.initialDetectionPolicy.random) return 'policy'
  return null
}

function candidatesFor(
  config: HarnessConfig,
  observation: SchedulerObservation,
  state: SchedulerState,
  plan: AdaptivePlan,
  interval: number,
  compaction: boolean,
): TriggerKind[] {
  const policy = config.fixedProbes
  const candidates: TriggerKind[] = []
  if (policy === undefined) {
    if (observation.manual) candidates.push('manual')
    if (plan.rules.length > 0 && !plan.throttled) candidates.push('risk-adaptive')
    if (compaction) candidates.push('compaction-event')
    if (observation.effectiveContextTokens - state.lastIntervalTokens >= interval) candidates.push('token-interval')
    if (observation.sample < config.explorationRatio) candidates.push('random-sampling')
    return candidates
  }
  if (policy.enabled) {
    if (policy.triggers.manual && observation.manual) candidates.push('manual')
    if (policy.triggers['tool-call'] && observation.highRiskTool === true) candidates.push('tool-call')
    if (policy.triggers['every-turn']) candidates.push('every-turn')
    if (policy.triggers.compaction && compaction) candidates.push('compaction-event')
    if (policy.triggers['token-interval'] && observation.effectiveContextTokens - state.lastIntervalTokens >= interval) {
      candidates.push('token-interval')
    }
  }
  if (policy.smart && plan.rules.length > 0 && !plan.throttled) candidates.push('risk-adaptive')
  if (config.initialDetectionPolicy.random && observation.sample < config.explorationRatio) candidates.push('random-sampling')
  return candidates
}

/**
 * One structured decision. Token interval uses effective context only.
 * A manual request skips cooldown, the extra-cost cap, and the probe budget.
 * It still stops when the plugin is disabled, the session context is missing,
 * or another check already holds the slot.
 */
export function decideTrigger(
  state: SchedulerState,
  observation: SchedulerObservation,
  options: SchedulerOptions,
): { state: SchedulerState, decision: TriggerDecision } {
  if (observation.snapshotId.trim().length === 0) throw new ContractError('snapshotId must be non-empty')
  nonNegative(observation.effectiveContextTokens, 'effectiveContextTokens')
  nonNegative(observation.cumulativeTokens, 'cumulativeTokens')
  nonNegative(observation.tokensSinceCompaction, 'tokensSinceCompaction')
  nonNegative(observation.turn, 'turn')
  nonNegative(observation.compactionCount, 'compactionCount')
  nonNegative(observation.nowMs, 'nowMs')
  nonNegative(observation.inspectorCalls, 'inspectorCalls')
  nonNegative(observation.inFlightChecks, 'inFlightChecks')
  if (!Number.isFinite(observation.sample) || observation.sample < 0 || observation.sample >= 1) {
    throw new ContractError('sample must be in [0, 1)')
  }
  if (observation.extraCostRatio !== null && (!Number.isFinite(observation.extraCostRatio) || observation.extraCostRatio < 0)) {
    throw new ContractError('extraCostRatio must be null or non-negative')
  }
  if (!Number.isFinite(options.cooldownMs) || options.cooldownMs < 0) {
    throw new ContractError('cooldownMs must be non-negative')
  }

  const countAdvanced = observation.compactionCount > state.lastCompactionCount
  const eventPulse = observation.compactionEvent && !state.compactionLatched
  const plan = planAdaptiveCheck({
    rules: observation.rules ?? [],
    config: options.config,
    compactionBoost: countAdvanced || eventPulse,
    extraCostRatio: observation.extraCostRatio,
  })
  const interval = Math.max(1, Math.round(options.config.initialDetectionPolicy.contextTokenInterval * plan.intervalScale))
  const candidates = candidatesFor(options.config, observation, state, plan, interval, countAdvanced || eventPulse)

  const suppressed: SuppressedTrigger[] = []
  let selected: TriggerKind | null = null
  for (const kind of PRIORITY) {
    if (!candidates.includes(kind)) continue
    const guard = guardFor(kind, options.config, observation, state, options.cooldownMs, plan)
    if (guard === null) {
      if (selected === null) selected = kind
      continue
    }
    suppressed.push({ kind, guard })
  }

  let next: SchedulerState = {
    ...state,
    compactionLatched: observation.compactionEvent ? state.compactionLatched : false,
  }
  if (selected !== null) {
    next = {
      lastFireAtMs: observation.nowMs,
      lastIntervalTokens: selected === 'token-interval' ? observation.effectiveContextTokens : state.lastIntervalTokens,
      lastCompactionCount: selected === 'compaction-event' ? observation.compactionCount : state.lastCompactionCount,
      compactionLatched: selected === 'compaction-event' ? observation.compactionEvent : next.compactionLatched,
    }
  }

  const cooldownUntilMs = next.lastFireAtMs === null ? null : next.lastFireAtMs + options.cooldownMs
  return {
    state: next,
    decision: {
      fire: selected !== null,
      kind: selected,
      candidates,
      suppressed,
      snapshotId: observation.snapshotId,
      effectiveContextTokens: observation.effectiveContextTokens,
      cumulativeTokens: observation.cumulativeTokens,
      tokensSinceCompaction: observation.tokensSinceCompaction,
      turn: observation.turn,
      cooldownUntilMs,
      selectedRules: plan.rules,
      intervalScale: plan.intervalScale,
      throttled: plan.throttled,
    },
  }
}
