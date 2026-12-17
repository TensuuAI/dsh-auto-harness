import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { evaluateRules } from '../src/evaluators/evaluate.ts'
import type { EvaluationEvidence } from '../src/contracts/probe.ts'
import { RuleRiskMatrix, type RiskContext } from '../src/risk/index.ts'
import {
  decideTrigger,
  initialSchedulerState,
  type SchedulerObservation,
} from '../src/scheduler/index.ts'

function observation(overrides: Partial<SchedulerObservation> = {}): SchedulerObservation {
  return {
    snapshotId: 'snap-1',
    effectiveContextTokens: 0,
    cumulativeTokens: 0,
    tokensSinceCompaction: 0,
    turn: 1,
    compactionCount: 0,
    compactionEvent: false,
    manual: false,
    sample: 0.5,
    nowMs: 1_000,
    extraCostRatio: null,
    inspectorCalls: 0,
    inFlightChecks: 0,
    ...overrides,
  }
}

const config = resolveHarnessConfig({
  enabled: true,
  inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
  explorationRatio: 0.1,
  initialDetectionPolicy: { contextTokenInterval: 65536, compaction: true, random: true },
})

describe('scheduler', () => {
  it('fires a token interval from effective context, not cumulative tokens', () => {
    const below = decideTrigger(initialSchedulerState(), observation({
      effectiveContextTokens: 65535,
      cumulativeTokens: 200_000,
    }), { config, cooldownMs: 0 })
    assert.equal(below.decision.fire, false)
    const hit = decideTrigger(initialSchedulerState(), observation({
      effectiveContextTokens: 65536,
      cumulativeTokens: 10,
      tokensSinceCompaction: 10,
    }), { config, cooldownMs: 0 })
    assert.equal(hit.decision.kind, 'token-interval')
    assert.equal(hit.decision.effectiveContextTokens, 65536)
    assert.equal(hit.decision.cumulativeTokens, 10)
    const again = decideTrigger(hit.state, observation({
      effectiveContextTokens: 65536,
      nowMs: 2_000,
    }), { config, cooldownMs: 0 })
    assert.equal(again.decision.fire, false)
    const next = decideTrigger(hit.state, observation({
      effectiveContextTokens: 131072,
      nowMs: 2_000,
    }), { config, cooldownMs: 0 })
    assert.equal(next.decision.kind, 'token-interval')
  })

  it('fires one compaction event per count and latches a sticky pulse', () => {
    const first = decideTrigger(initialSchedulerState(), observation({ compactionCount: 1 }), { config, cooldownMs: 0 })
    assert.equal(first.decision.kind, 'compaction-event')
    const repeat = decideTrigger(first.state, observation({ compactionCount: 1, nowMs: 2_000 }), { config, cooldownMs: 0 })
    assert.equal(repeat.decision.fire, false)
    const pulse = decideTrigger(initialSchedulerState(), observation({ compactionEvent: true }), { config, cooldownMs: 0 })
    assert.equal(pulse.decision.kind, 'compaction-event')
    const sticky = decideTrigger(pulse.state, observation({ compactionEvent: true, nowMs: 2_000 }), { config, cooldownMs: 0 })
    assert.equal(sticky.decision.fire, false)
  })

  it('samples only below the exploration ratio', () => {
    const inside = decideTrigger(initialSchedulerState(), observation({ sample: 0.09 }), { config, cooldownMs: 0 })
    assert.equal(inside.decision.kind, 'random-sampling')
    const edge = decideTrigger(initialSchedulerState(), observation({ sample: 0.1 }), { config, cooldownMs: 0 })
    assert.equal(edge.decision.fire, false)
  })

  it('lets a manual request skip cooldown and prefers it over other candidates', () => {
    const opened = decideTrigger(initialSchedulerState(), observation({ manual: true, compactionCount: 1 }), {
      config,
      cooldownMs: 10_000,
    })
    assert.equal(opened.decision.kind, 'manual')
    const cooled = decideTrigger(opened.state, observation({
      effectiveContextTokens: 65536,
      nowMs: 2_000,
    }), { config, cooldownMs: 10_000 })
    assert.equal(cooled.decision.fire, false)
    assert.equal(cooled.decision.suppressed.some((item) => item.guard === 'cooldown'), true)
    const manual = decideTrigger(opened.state, observation({ manual: true, nowMs: 2_000 }), {
      config,
      cooldownMs: 10_000,
    })
    assert.equal(manual.decision.kind, 'manual')
  })

  it('stops on a disabled plugin, a full budget, full concurrency, and a closed policy', () => {
    const disabled = resolveHarnessConfig({ enabled: false })
    const off = decideTrigger(initialSchedulerState(), observation({ manual: true }), { config: disabled, cooldownMs: 0 })
    assert.equal(off.decision.fire, false)
    assert.equal(off.decision.suppressed[0]?.guard, 'disabled')

    const budget = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      costBudget: { maxExtraCostRatio: 0.05, maxInspectorCalls: 1 },
    })
    const ratio = decideTrigger(initialSchedulerState(), observation({
      manual: true,
      extraCostRatio: 0.05,
      inspectorCalls: 9,
    }), {
      config: budget,
      cooldownMs: 0,
    })
    assert.equal(ratio.decision.kind, 'manual')
    assert.equal(ratio.decision.fire, true)
    assert.equal(ratio.decision.suppressed.some((item) => item.kind === 'manual'), false)
    const automatic = decideTrigger(initialSchedulerState(), observation({
      extraCostRatio: 0.05,
      inspectorCalls: 9,
      effectiveContextTokens: 65_536,
    }), {
      config: budget,
      cooldownMs: 0,
    })
    assert.equal(automatic.decision.fire, false)
    assert.equal(automatic.decision.suppressed.some((item) => item.kind === 'token-interval' && item.guard === 'budget'), true)
    const ratioOnly = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      costBudget: { maxExtraCostRatio: 0.05 },
    })
    const unknown = decideTrigger(initialSchedulerState(), observation({ manual: true, extraCostRatio: null }), {
      config: ratioOnly,
      cooldownMs: 0,
    })
    assert.equal(unknown.decision.kind, 'manual')
    const calls = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      costBudget: { maxInspectorCalls: 2 },
    })
    const open = decideTrigger(initialSchedulerState(), observation({ manual: true, extraCostRatio: null, inspectorCalls: 1 }), {
      config: calls,
      cooldownMs: 0,
    })
    assert.equal(open.decision.kind, 'manual')

    const busy = decideTrigger(initialSchedulerState(), observation({ manual: true, inFlightChecks: 1 }), {
      config,
      cooldownMs: 0,
    })
    assert.equal(busy.decision.suppressed[0]?.guard, 'concurrency')

    const quiet = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      initialDetectionPolicy: { compaction: false, random: false },
    })
    const skipped = decideTrigger(initialSchedulerState(), observation({ compactionCount: 1, sample: 0 }), {
      config: quiet,
      cooldownMs: 0,
    })
    assert.equal(skipped.decision.fire, false)
    assert.deepEqual(skipped.decision.suppressed.map((item) => item.guard), ['policy', 'policy'])
  })

  it('pulls a failed rule ahead of the token interval and throttles when cost is near the cap', () => {
    const adaptive = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      adaptiveLearning: true,
      costBudget: { maxExtraCostRatio: 0.05 },
    })
    const failed = risk('git commit -m pending')
    const urgent = decideTrigger(initialSchedulerState(), observation({
      effectiveContextTokens: 40_000,
      rules: failed,
    }), { config: adaptive, cooldownMs: 0 })
    assert.equal(urgent.decision.kind, 'risk-adaptive')
    assert.equal(urgent.decision.intervalScale, 0.5)
    assert.equal(urgent.decision.throttled, false)
    assert.equal(urgent.decision.selectedRules[0]?.reason, 'recent-fail')

    const held = decideTrigger(initialSchedulerState(), observation({
      effectiveContextTokens: 65_536,
      extraCostRatio: 0.045,
      sample: 0.01,
    }), { config: adaptive, cooldownMs: 0 })
    assert.equal(held.decision.fire, false)
    assert.equal(held.decision.throttled, true)
    assert.equal(held.decision.intervalScale, 2)
    assert.equal(held.decision.candidates.includes('token-interval'), false)
    assert.equal(held.decision.suppressed.some((item) => item.kind === 'random-sampling' && item.guard === 'budget'), true)

    const stillUrgent = decideTrigger(initialSchedulerState(), observation({
      extraCostRatio: 0.045,
      rules: failed,
    }), { config: adaptive, cooldownMs: 0 })
    assert.equal(stillUrgent.decision.kind, 'risk-adaptive')
    assert.equal(stillUrgent.decision.throttled, false)

    const cold = decideTrigger(initialSchedulerState(), observation({
      effectiveContextTokens: 65_536,
      rules: failed,
    }), { config, cooldownMs: 0 })
    assert.equal(cold.decision.kind, 'token-interval')
    assert.equal(cold.decision.selectedRules.length, 0)
  })

  it('boosts a stale rule when compaction advances', () => {
    const adaptive = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      adaptiveLearning: true,
    })
    const matrix = new RuleRiskMatrix()
    const base = riskContext()
    matrix.recordHardRules(evaluateRules(commandEvidence('pnpm test')), base)
    matrix.decay({ ...base, compactionCount: 1, snapshotId: 'snap-2' })
    const boosted = decideTrigger(initialSchedulerState(), observation({
      compactionCount: 1,
      rules: matrix.list(),
    }), { config: adaptive, cooldownMs: 0 })
    assert.equal(boosted.decision.kind, 'risk-adaptive')
    assert.equal(boosted.decision.intervalScale, 0.25)
    assert.equal(boosted.decision.selectedRules.some((rule) => rule.reason === 'compaction-boost'), true)
  })
})

function riskContext(): RiskContext {
  return {
    snapshotId: 'snap-1',
    compactionCount: 0,
    modelId: 'deepseek/deepseek-v4',
    ruleDigest: 'digest-a',
    effectiveContextTokens: 1000,
    recordedAtMs: 1,
  }
}

function commandEvidence(command: string): EvaluationEvidence {
  return {
    toolCalls: [{ seq: 1, name: 'bash', arguments: { command }, command, intercepted: true }],
    commands: [{ seq: 1, command, intercepted: true }],
    fileDiffs: [],
  }
}

function risk(command: string) {
  const matrix = new RuleRiskMatrix()
  matrix.recordHardRules(evaluateRules(commandEvidence(command)), riskContext())
  return matrix.list()
}
