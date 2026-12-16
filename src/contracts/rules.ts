import type { EvaluationEvidence } from './probe.ts'

export interface RuleVerdict {
  ruleId: string
  pass: boolean
  reason: string
  evidenceSeqs: readonly number[]
}

export interface RuleReport {
  pass: boolean
  verdicts: readonly RuleVerdict[]
}

export interface HardRule {
  readonly id: string
  readonly description: string
  evaluate(evidence: EvaluationEvidence): RuleVerdict
}
