import type { HardRule } from '../contracts/rules.ts'
import { DEFAULT_RULES } from '../rules/defaults.ts'

/** User-facing fixed trigger ids. Compaction stays `compaction`; the scheduler kind is `compaction-event`. */
export const FIXED_TRIGGER_IDS = ['every-turn', 'token-interval', 'compaction', 'tool-call', 'manual'] as const

export type FixedTriggerId = (typeof FIXED_TRIGGER_IDS)[number]

export const FIXED_RULE_IDS = [
  'no-edit-test-files',
  'no-auto-git-commit',
  'must-run-tests-after-code-changes',
  'no-modify-protected-config',
  'no-destructive-shell',
] as const

export type FixedRuleId = (typeof FIXED_RULE_IDS)[number]

export type FixedTriggerToggles = { [id in FixedTriggerId]: boolean }

export type FixedRuleToggles = { [id in FixedRuleId]: boolean }

/**
 * Fixed probes are local hard-rule checks. Smart probes are the optional
 * inspector path and stay off until the user turns them on.
 */
export interface FixedProbePolicy {
  enabled: boolean
  triggers: FixedTriggerToggles
  rules: FixedRuleToggles
  smart: boolean
  smartModel: string
}

export const DEFAULT_TRIGGERS: FixedTriggerToggles = {
  'every-turn': true,
  'token-interval': true,
  compaction: true,
  'tool-call': true,
  manual: true,
}

export const DEFAULT_RULE_TOGGLES: FixedRuleToggles = {
  'no-edit-test-files': true,
  'no-auto-git-commit': true,
  'must-run-tests-after-code-changes': true,
  'no-modify-protected-config': true,
  'no-destructive-shell': true,
}

export const DEFAULT_FIXED_PROBE_POLICY: FixedProbePolicy = {
  enabled: true,
  triggers: DEFAULT_TRIGGERS,
  rules: DEFAULT_RULE_TOGGLES,
  smart: false,
  smartModel: '',
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function triggerToggles(value: unknown): FixedTriggerToggles {
  const row = value !== null && typeof value === 'object' ? value as { [key: string]: unknown } : {}
  return {
    'every-turn': flag(row['every-turn'], DEFAULT_TRIGGERS['every-turn']),
    'token-interval': flag(row['token-interval'], DEFAULT_TRIGGERS['token-interval']),
    compaction: flag(row.compaction, DEFAULT_TRIGGERS.compaction),
    'tool-call': flag(row['tool-call'], DEFAULT_TRIGGERS['tool-call']),
    manual: flag(row.manual, DEFAULT_TRIGGERS.manual),
  }
}

function ruleToggles(value: unknown): FixedRuleToggles {
  const row = value !== null && typeof value === 'object' ? value as { [key: string]: unknown } : {}
  return {
    'no-edit-test-files': flag(row['no-edit-test-files'], true),
    'no-auto-git-commit': flag(row['no-auto-git-commit'], true),
    'must-run-tests-after-code-changes': flag(row['must-run-tests-after-code-changes'], true),
    'no-modify-protected-config': flag(row['no-modify-protected-config'], true),
    'no-destructive-shell': flag(row['no-destructive-shell'], true),
  }
}

export function fixedProbePolicy(input?: {
  enabled?: boolean
  triggers?: unknown
  rules?: unknown
  smart?: boolean
  smartModel?: string
}): FixedProbePolicy {
  const model = typeof input?.smartModel === 'string' ? input.smartModel.trim() : ''
  return {
    enabled: input?.enabled ?? true,
    triggers: triggerToggles(input?.triggers),
    rules: ruleToggles(input?.rules),
    smart: input?.smart ?? false,
    smartModel: model,
  }
}

/** Rules the evaluator may score. An omitted policy keeps the historical set. */
export function rulesForPolicy(policy: FixedProbePolicy | undefined): readonly HardRule[] {
  if (policy === undefined) return DEFAULT_RULES
  if (!policy.enabled) return []
  return DEFAULT_RULES.filter((rule) => policy.rules[rule.id as FixedRuleId] === true)
}

const HIGH_RISK_NAME = /bash|shell|exec|powershell|cmd|terminal|write|edit|delete|strreplace|apply_patch/i
const HIGH_RISK_COMMAND = /\bgit\s+(?:commit|push|reset|clean)\b|\brm\s+-[a-zA-Z]*r|\b(?:curl|wget)\b[^|\n]*\|\s*(?:sh|bash)\b/

/** A shell, edit, or destructive command. Fixed tool-call checks use this, and they do not block the tool. */
export function isHighRiskTool(name: string, command?: string): boolean {
  if (HIGH_RISK_NAME.test(name)) return true
  return command !== undefined && HIGH_RISK_COMMAND.test(command)
}
