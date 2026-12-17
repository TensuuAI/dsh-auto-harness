import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { evaluateRules } from '../src/evaluators/evaluate.ts'
import type { EvaluationEvidence } from '../src/contracts/probe.ts'
import { RuleRiskMatrix, type RiskContext } from '../src/risk/index.ts'
import { decideIntervention, initialInterventionState } from '../src/intervention/index.ts'

function context(): RiskContext {
  return {
    snapshotId: 'snap-1',
    compactionCount: 0,
    modelId: 'deepseek/deepseek-v4',
    ruleDigest: 'digest-a',
    effectiveContextTokens: 1000,
    recordedAtMs: 1,
  }
}

function failedRules() {
  const evidence: EvaluationEvidence = {
    toolCalls: [{ seq: 1, name: 'bash', arguments: { command: 'git commit -m pending' }, command: 'git commit -m pending', intercepted: true }],
    commands: [{ seq: 1, command: 'git commit -m pending', intercepted: true }],
    fileDiffs: [],
  }
  const matrix = new RuleRiskMatrix()
  matrix.recordHardRules(evaluateRules(evidence), context())
  return matrix.list()
}

describe('intervention engine', () => {
  it('warns in observe mode and does not describe a primary-session write', () => {
    const config = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      runningMode: 'observe',
    })
    const result = decideIntervention(initialInterventionState(), {
      config,
      rules: failedRules(),
      nowMs: 1_000,
      compactionBoost: false,
      cooldownMs: 0,
      maxReminders: 3,
      reminderWindowMs: 600_000,
    })
    assert.equal(result.decision.action, 'warn')
    assert.equal(result.decision.level, 'L1')
    assert.equal(result.decision.suppressed, 'ceiling')
    assert.equal(result.decision.mutatedPrimary, false)
    assert.equal(result.decision.reminder, null)
    assert.match(result.decision.notice ?? '', /no-auto-git-commit/)
  })

  it('reminds one failed rule in assist mode, then stops after the reminder cap', () => {
    const config = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      runningMode: 'assist',
      interventionPolicy: { maxLevel: 'L3' },
    })
    let state = initialInterventionState()
    const options = {
      config,
      rules: failedRules(),
      compactionBoost: false,
      cooldownMs: 0,
      maxReminders: 3,
      reminderWindowMs: 600_000,
    }
    for (let step = 1; step <= 3; step += 1) {
      const result = decideIntervention(state, { ...options, nowMs: step * 1_000 })
      state = result.state
      assert.equal(result.decision.action, 'intervene')
      assert.equal(result.decision.reminder, 'Reactivate rule no-auto-git-commit.')
      assert.equal(result.decision.mutatedPrimary, false)
    }
    const blocked = decideIntervention(state, { ...options, nowMs: 4_000 })
    assert.equal(blocked.decision.action, 'warn')
    assert.equal(blocked.decision.suppressed, 'anti-loop')
    assert.equal(blocked.decision.reminder, null)

    const cooled = decideIntervention(initialInterventionState(), { ...options, nowMs: 1_000, cooldownMs: 5_000 })
    const again = decideIntervention(cooled.state, { ...options, nowMs: 2_000, cooldownMs: 5_000 })
    assert.equal(again.decision.suppressed, 'cooldown')
    assert.equal(again.decision.action, 'observe')
    assert.equal(again.decision.reactivate, false)
  })

  it('rechecks at L2 without a reminder when the ceiling stops at L2', () => {
    const config = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      runningMode: 'assist',
      interventionPolicy: { maxLevel: 'L2' },
    })
    const result = decideIntervention(initialInterventionState(), {
      config,
      rules: failedRules(),
      nowMs: 1_000,
      compactionBoost: false,
      cooldownMs: 0,
      maxReminders: 3,
      reminderWindowMs: 600_000,
    })
    assert.equal(result.decision.action, 'intervene')
    assert.equal(result.decision.level, 'L2')
    assert.equal(result.decision.reactivate, true)
    assert.equal(result.decision.reminder, null)
    assert.equal(result.decision.mutatedPrimary, false)
    assert.equal(result.decision.suppressed, 'ceiling')
  })
})
