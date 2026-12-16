import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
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
    const ratio = decideTrigger(initialSchedulerState(), observation({ manual: true, extraCostRatio: 0.05 }), {
      config: budget,
      cooldownMs: 0,
    })
    assert.equal(ratio.decision.suppressed[0]?.guard, 'budget')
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
})
