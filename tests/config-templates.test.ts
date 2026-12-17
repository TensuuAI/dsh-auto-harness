import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { DEFAULT_CONTEXT_TOKEN_INTERVAL, resolveHarnessConfig } from '../src/config.ts'
import { listPresetTemplates, resolveTemplate, TEMPLATE_IDS, TEMPLATE_STAGES } from '../src/templates/index.ts'

const custom = {
  probeGeneration: 'Generate probes from the caller notes.',
  evaluation: 'Score with Pass, Partial, Fail, Inconclusive, Stale, or Untested.',
  policyLearning: 'Suggest the next check without changing a hard policy.',
  interventionAdvice: 'Recommend continue or notify.',
}

describe('harness config', () => {
  it('starts disabled, in observe mode, on the standard template', () => {
    const config = resolveHarnessConfig()
    assert.equal(config.enabled, false)
    assert.equal(config.runningMode, 'observe')
    assert.equal(config.promptTemplate, 'standard')
    assert.equal(config.template.id, 'standard')
    assert.equal(config.initialDetectionPolicy.contextTokenInterval, DEFAULT_CONTEXT_TOKEN_INTERVAL)
    assert.equal(config.initialDetectionPolicy.compaction, true)
    assert.equal(config.initialDetectionPolicy.random, true)
    assert.equal(config.adaptiveLearning, false)
    assert.equal(config.explorationRatio, 0.1)
    assert.equal(config.maxConcurrency, 1)
    assert.equal(config.interventionPolicy.maxLevel, 'L1')
    assert.equal(config.telemetry.local, true)
    assert.equal(config.telemetry.exportExperiments, false)
    assert.equal(config.customTemplate, undefined)
    assert.deepEqual(config.costBudget, {})
  })

  it('requires an inspector model when enabled and keeps the mode ceiling', () => {
    assert.throws(
      () => resolveHarnessConfig({ enabled: true }),
      /inspectorModel\.provider/,
    )
    const enabled = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4', reasoningEffort: 'high' },
      runningMode: 'guard',
      interventionPolicy: { maxLevel: 'L5' },
      explorationRatio: 0,
      costBudget: { maxExtraCostRatio: 0.05, maxInspectorCalls: 4 },
    })
    assert.equal(enabled.inspectorModel.model, 'deepseek-v4')
    assert.equal(enabled.inspectorModel.reasoningEffort, 'high')
    assert.equal(enabled.interventionPolicy.maxLevel, 'L5')
    assert.equal(enabled.costBudget.maxInspectorCalls, 4)
    assert.throws(
      () => resolveHarnessConfig({ runningMode: 'observe', interventionPolicy: { maxLevel: 'L4' } }),
      /observe mode allows intervention up to L1/,
    )
    assert.throws(() => resolveHarnessConfig({ explorationRatio: 1.2 }), /explorationRatio/)
    assert.throws(() => resolveHarnessConfig({ promptTemplate: 'custom' }), /custom template requires/)
  })

  it('keeps custom stage text on the resolved template', () => {
    const config = resolveHarnessConfig({ promptTemplate: 'custom', customTemplate: custom })
    assert.equal(config.template.stages.probeGeneration, custom.probeGeneration)
    assert.equal(config.customTemplate?.evaluation, custom.evaluation)
  })
})

describe('detection templates', () => {
  it('ships six ids and four stages without a rule-file loader', () => {
    assert.deepEqual([...TEMPLATE_IDS], ['standard', 'lightweight', 'strict', 'workflow', 'research', 'custom'])
    const presets = listPresetTemplates()
    assert.deepEqual(presets.map((template) => template.id), [
      'standard',
      'lightweight',
      'strict',
      'workflow',
      'research',
    ])
    const source = readFileSync(new URL('../src/templates/presets.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('AGENTS.md'), false)
    assert.equal(source.includes('node:fs'), false)
    for (const template of presets) {
      for (const stage of TEMPLATE_STAGES) {
        const text = template.stages[stage]
        assert.equal(text.trim().length > 0, true)
        assert.equal(text.includes('already in this session'), true)
        assert.equal(/AGENTS\.md|discoverBaseline|loadRules/u.test(text), false)
      }
    }
    const resolved = resolveTemplate('custom', custom)
    assert.equal(resolved.id, 'custom')
    assert.equal(resolved.stages.interventionAdvice, custom.interventionAdvice)
    assert.match(presets[1]?.stages.probeGeneration ?? '', /exactly one behavioral probe/)
    assert.match(presets[4]?.stages.probeGeneration ?? '', /recall, comprehension, behavioral, and conflict/)
  })
})
