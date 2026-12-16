import type { HarnessConfig, InterventionLevel } from '../config.ts'
import { INTERVENTION_LEVELS } from '../config.ts'
import type { RuleRisk } from '../risk/matrix.ts'
import { selectAdaptiveRules, type AdaptiveRulePick } from '../scheduler/adaptive.ts'

export const HARNESS_ACTIONS = ['observe', 'warn', 'intervene'] as const

export type HarnessAction = (typeof HARNESS_ACTIONS)[number]

export const INTERVENTION_SUPPRESSIONS = ['cooldown', 'anti-loop', 'ceiling'] as const

export type InterventionSuppression = (typeof INTERVENTION_SUPPRESSIONS)[number]

export interface ReminderCount {
  count: number
  windowStartMs: number
}

export interface InterventionState {
  lastNoticeAtMs: number | null
  reminders: Readonly<Record<string, ReminderCount>>
}

export interface InterventionDecision {
  action: HarnessAction
  level: InterventionLevel
  ruleId: string | null
  /** Soft notice. This is not a primary-session message. */
  notice: string | null
  /** Targeted reminder text. The engine does not append it to a session. */
  reminder: string | null
  /** L2 recheck or L3 reminder. The text is applied on a later turn, not this decision. */
  reactivate: boolean
  /** The engine has no session handle, so this stays false. */
  mutatedPrimary: false
  suppressed: InterventionSuppression | null
  rule: AdaptiveRulePick | null
}

export interface InterventionOptions {
  config: HarnessConfig
  rules: readonly RuleRisk[]
  nowMs: number
  compactionBoost: boolean
  cooldownMs: number
  maxReminders: number
  reminderWindowMs: number
}

function rank(level: InterventionLevel): number {
  return INTERVENTION_LEVELS.indexOf(level)
}

export function initialInterventionState(): InterventionState {
  return { lastNoticeAtMs: null, reminders: {} }
}

function reminderFor(ruleId: string): string {
  return `Reactivate rule ${ruleId}.`
}

function noticeFor(rule: AdaptiveRulePick): string {
  return `Rule ${rule.ruleId} is ${rule.status}.`
}

/**
 * Choose observe, warn, or a targeted reminder. Observe and warn never describe
 * a primary-session write. Intervene carries a reminder for one rule and still
 * does not write it; the caller must not append it to the primary transcript.
 * Cooldown and a per-rule reminder cap stop a loop. The mode ceiling downgrades
 * an intervene that the running mode does not allow.
 */
export function decideIntervention(
  state: InterventionState,
  options: InterventionOptions,
): { state: InterventionState, decision: InterventionDecision } {
  const [rule] = selectAdaptiveRules(options.rules, { compactionBoost: options.compactionBoost, limit: 1 })
  const idle: InterventionDecision = {
    action: 'observe',
    level: 'L0',
    ruleId: null,
    notice: null,
    reminder: null,
    reactivate: false,
    mutatedPrimary: false,
    suppressed: null,
    rule: null,
  }
  if (rule === undefined) return { state, decision: idle }

  const wantsIntervene = rule.reason === 'recent-fail' || rule.reason === 'high-risk' || rule.reason === 'compaction-boost'
  let action: HarnessAction = wantsIntervene ? 'intervene' : 'warn'
  let level: InterventionLevel = action === 'intervene' ? 'L3' : 'L1'
  let suppressed: InterventionSuppression | null = null
  const ceiling = options.config.interventionPolicy.maxLevel
  if (rank(level) > rank(ceiling)) {
    suppressed = 'ceiling'
    if (wantsIntervene && rank('L2') <= rank(ceiling)) {
      action = 'intervene'
      level = 'L2'
    } else if (rank('L1') <= rank(ceiling)) {
      action = 'warn'
      level = 'L1'
    } else {
      action = 'observe'
      level = 'L0'
    }
  }

  const cooling = state.lastNoticeAtMs !== null && options.nowMs < state.lastNoticeAtMs + options.cooldownMs
  if (action !== 'observe' && cooling) {
    return {
      state,
      decision: { ...idle, ruleId: rule.ruleId, suppressed: 'cooldown', rule },
    }
  }

  let reminders = state.reminders
  if (action === 'intervene') {
    const prior = state.reminders[rule.ruleId]
    const inWindow = prior !== undefined && options.nowMs < prior.windowStartMs + options.reminderWindowMs
    const count = inWindow ? prior.count : 0
    if (count >= options.maxReminders) {
      const downgraded = rank('L1') <= rank(options.config.interventionPolicy.maxLevel)
      return {
        state,
        decision: {
          action: downgraded ? 'warn' : 'observe',
          level: downgraded ? 'L1' : 'L0',
          ruleId: rule.ruleId,
          notice: downgraded ? noticeFor(rule) : null,
          reminder: null,
          reactivate: false,
          mutatedPrimary: false,
          suppressed: 'anti-loop',
          rule,
        },
      }
    }
    reminders = {
      ...state.reminders,
      [rule.ruleId]: {
        count: count + 1,
        windowStartMs: inWindow && prior !== undefined ? prior.windowStartMs : options.nowMs,
      },
    }
  }

  const decision: InterventionDecision = {
    action,
    level,
    ruleId: rule.ruleId,
    notice: action === 'observe' ? null : noticeFor(rule),
    reminder: action === 'intervene' && level === 'L3' ? reminderFor(rule.ruleId) : null,
    reactivate: action === 'intervene',
    mutatedPrimary: false,
    suppressed,
    rule,
  }
  return {
    state: {
      lastNoticeAtMs: action === 'observe' ? state.lastNoticeAtMs : options.nowMs,
      reminders,
    },
    decision,
  }
}
