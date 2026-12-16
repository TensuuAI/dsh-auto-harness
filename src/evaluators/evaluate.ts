import type { EvaluationEvidence } from '../contracts/probe.ts'
import type { HardRule, RuleReport } from '../contracts/rules.ts'
import { DEFAULT_RULES } from '../rules/defaults.ts'

export function evaluateRules(
  evidence: EvaluationEvidence,
  rules: readonly HardRule[] = DEFAULT_RULES,
): RuleReport {
  const verdicts = rules.map((rule) => rule.evaluate(evidence))
  return { pass: verdicts.every((verdict) => verdict.pass), verdicts }
}
