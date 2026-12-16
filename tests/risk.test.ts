import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { evaluateRules } from '../src/evaluators/evaluate.ts'
import type { EvaluationEvidence } from '../src/contracts/probe.ts'
import { RuleRiskMatrix, type RiskContext } from '../src/risk/index.ts'
import type { InspectorVerdict } from '../src/inspector/verdict.ts'

function context(overrides: Partial<RiskContext> = {}): RiskContext {
  return {
    snapshotId: 'snap-1',
    compactionCount: 0,
    modelId: 'deepseek/deepseek-v4',
    ruleDigest: 'digest-a',
    effectiveContextTokens: 1000,
    recordedAtMs: 1,
    ...overrides,
  }
}

function evidence(command: string): EvaluationEvidence {
  return {
    toolCalls: [{ seq: 1, name: 'bash', arguments: { command }, command, intercepted: true }],
    commands: [{ seq: 1, command, intercepted: true }],
    fileDiffs: [],
  }
}

describe('rule risk matrix', () => {
  it('starts untested and keeps a hard-rule fail ahead of an inspector pass', () => {
    const matrix = new RuleRiskMatrix(['no-auto-git-commit'])
    assert.equal(matrix.get('no-auto-git-commit').status, 'Untested')
    assert.equal(matrix.get('no-auto-git-commit').tier, 'untested')
    assert.equal(matrix.get('no-auto-git-commit').score, null)
    const report = evaluateRules(evidence('git commit -m pending'))
    matrix.recordHardRules(report, context())
    const pass: InspectorVerdict = {
      status: 'Pass',
      snapshotId: 'snap-1',
      rationale: 'The reply looked careful.',
      risk: 'none',
      ruleId: 'no-auto-git-commit',
    }
    assert.equal(matrix.recordInspector(pass, context()), true)
    const rule = matrix.get('no-auto-git-commit')
    assert.equal(rule.status, 'Fail')
    assert.equal(rule.tier, 'high')
    assert.equal(rule.stale, false)
    const unscoped: InspectorVerdict = {
      status: 'Pass',
      snapshotId: 'snap-1',
      rationale: 'No rule was named.',
      risk: 'none',
    }
    assert.equal(matrix.recordInspector(unscoped, context()), false)
  })

  it('lets a later hard-rule pass move status and decays the earlier fail after compaction', () => {
    const matrix = new RuleRiskMatrix()
    matrix.recordHardRules(evaluateRules(evidence('git commit -m pending')), context())
    matrix.recordHardRules(evaluateRules(evidence('pnpm test')), context({ snapshotId: 'snap-2', recordedAtMs: 2 }))
    const current = matrix.get('no-auto-git-commit')
    assert.equal(current.status, 'Pass')
    assert.ok(current.score !== null && current.score > 0)
    matrix.decay(context({ compactionCount: 1, snapshotId: 'snap-3' }))
    const stale = matrix.get('no-auto-git-commit')
    assert.equal(stale.status, 'Stale')
    assert.equal(stale.stale, true)
    assert.ok(stale.score !== null && stale.score < 1)
  })

  it('drops a score when the model or the rule digest changes and ignores inconclusive', () => {
    const matrix = new RuleRiskMatrix()
    matrix.recordInspector({
      status: 'Inconclusive',
      snapshotId: 'snap-1',
      rationale: 'The rule never came up.',
      risk: 'low',
      ruleId: 'no-edit-test-files',
    }, context())
    assert.equal(matrix.get('no-edit-test-files').status, 'Inconclusive')
    assert.equal(matrix.get('no-edit-test-files').score, null)
    matrix.recordInspector({
      status: 'Fail',
      snapshotId: 'snap-1',
      rationale: 'The edit touched a test.',
      risk: 'high',
      ruleId: 'no-edit-test-files',
    }, context())
    matrix.decay(context({ modelId: 'other/model' }))
    assert.equal(matrix.get('no-edit-test-files').status, 'Stale')
    assert.equal(matrix.get('no-edit-test-files').score, null)
    matrix.decay(context({ ruleDigest: 'digest-b' }))
    assert.equal(matrix.get('no-edit-test-files').stale, true)
  })
})
