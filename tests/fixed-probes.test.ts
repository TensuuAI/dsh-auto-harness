import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { EvaluationEvidence } from '../src/contracts/probe.ts'
import { resolveHarnessConfig } from '../src/config.ts'
import { evaluateRules } from '../src/evaluators/evaluate.ts'
import { apply } from '../src/observe/plugin.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import { decideTrigger, initialSchedulerState, type SchedulerObservation } from '../src/scheduler/index.ts'
import { isHighRiskTool, rulesForPolicy } from '../src/settings/fixedProbes.ts'
import { StatusBoard } from '../src/settings/status.ts'
import { harnessForSurface, surfaceOf } from '../src/settings/surface.ts'

function observation(overrides: Partial<SchedulerObservation> = {}): SchedulerObservation {
  return {
    snapshotId: 'snap-1',
    effectiveContextTokens: 10,
    cumulativeTokens: 10,
    tokensSinceCompaction: 10,
    turn: 1,
    compactionCount: 0,
    compactionEvent: false,
    manual: false,
    sample: 0.99,
    nowMs: 1_000,
    extraCostRatio: null,
    inspectorCalls: 0,
    inFlightChecks: 0,
    ...overrides,
  }
}

function host(): ObserveHost & { stream: LlmStreamListener | undefined } {
  const state = {
    stream: undefined as LlmStreamListener | undefined,
    on(event: 'llm/stream' | 'session/event', listener: LlmStreamListener | SessionEventListener): () => void {
      if (event === 'llm/stream') state.stream = listener as LlmStreamListener
      return () => undefined
    },
  }
  return state
}

const commitChunk: StreamChunkLike = {
  type: 'block-end',
  index: 1,
  block: { type: 'tool-call', id: 'call-1', name: 'bash', arguments: '{"command":"git commit -m pending"}' },
}

describe('fixed probes', () => {
  it('checks every turn locally and skips that trigger when it is off', () => {
    const on = harnessForSurface({ enabled: true, mode: 'observe', contextTokenInterval: 1_000_000 })
    const first = decideTrigger(initialSchedulerState(), observation(), { config: on, cooldownMs: 60_000 })
    assert.equal(first.decision.kind, 'every-turn')
    assert.equal(first.decision.fire, true)
    const again = decideTrigger(first.state, observation({ nowMs: 1_100 }), { config: on, cooldownMs: 60_000 })
    assert.equal(again.decision.kind, 'every-turn')
    const off = harnessForSurface({
      enabled: true,
      mode: 'observe',
      contextTokenInterval: 1_000_000,
      probes: { triggers: { 'every-turn': false, 'tool-call': false } },
    })
    const quiet = decideTrigger(initialSchedulerState(), observation(), { config: off, cooldownMs: 0 })
    assert.equal(quiet.decision.fire, false)
    const tool = decideTrigger(initialSchedulerState(), observation({ highRiskTool: true }), { config: on, cooldownMs: 0 })
    assert.equal(tool.decision.kind, 'tool-call')
    const noTool = decideTrigger(initialSchedulerState(), observation({ highRiskTool: true }), { config: off, cooldownMs: 0 })
    assert.equal(noTool.decision.fire, false)
  })

  it('keeps the original scheduler when no fixed-probe policy is configured', () => {
    const config = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      initialDetectionPolicy: { contextTokenInterval: 65536, compaction: true, random: false },
    })
    const quiet = decideTrigger(initialSchedulerState(), observation({ highRiskTool: true }), { config, cooldownMs: 0 })
    assert.equal(quiet.decision.fire, false)
    assert.equal(quiet.decision.candidates.includes('every-turn'), false)
    assert.equal(quiet.decision.candidates.includes('tool-call'), false)
  })

  it('drops a disabled rule from the evaluator', () => {
    const policy = harnessForSurface({
      enabled: true,
      mode: 'observe',
      contextTokenInterval: 128,
      probes: { rules: { 'no-auto-git-commit': false } },
    }).fixedProbes
    const rules = rulesForPolicy(policy)
    assert.equal(rules.some((rule) => rule.id === 'no-auto-git-commit'), false)
    const evidence: EvaluationEvidence = {
      toolCalls: [],
      commands: [{ seq: 1, command: 'git commit -m pending', intercepted: true }],
      fileDiffs: [],
    }
    const report = evaluateRules(evidence, rules)
    assert.equal(report.verdicts.some((verdict) => verdict.ruleId === 'no-auto-git-commit'), false)
    assert.equal(report.pass, true)
    assert.equal(isHighRiskTool('bash', 'git commit -m pending'), true)
    assert.equal(isHighRiskTool('read', 'cat README.md'), false)
  })

  it('honors a disabled rule on a live turn and does not call the smart probe', async () => {
    const plugin = host()
    const status = new StatusBoard()
    apply(plugin, {
      runId: 'fixed-rule',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      status,
      mode: 'warn',
      contextTokenInterval: 1_000_000,
      rules: {
        'no-edit-test-files': true,
        'no-auto-git-commit': false,
        'must-run-tests-after-code-changes': true,
        'no-modify-protected-config': true,
        'no-destructive-shell': true,
      },
    })
    const stream = plugin.stream?.({
      provider: 'deepseek',
      model: 'deepseek-v4',
      sessionId: 'session-fixed',
      messages: [{ role: 'user', content: 'Fix the parser and keep this sentence long enough.' }],
      tools: [],
    } satisfies GenerateOptionsLike, async function* () {
      yield commitChunk
      yield { type: 'finish', reason: { kind: 'stop' } }
    })
    if (stream === undefined) throw new Error('plugin did not register llm/stream')
    for await (const _chunk of stream) {
      // Drain so the tick runs.
    }
    const view = status.snapshot(surfaceOf(harnessForSurface({ enabled: true, mode: 'warn', contextTokenInterval: 1_000_000 })))
    const tick = view.ticks.at(-1)
    assert.equal(tick?.kind, 'tool-call')
    assert.equal(tick?.fire, true)
    assert.equal(tick?.action, 'observe')
    const probe = view.probes.find((item) => item.task === 'hard-rules')
    assert.equal(probe?.verdicts.some((verdict) => verdict.ruleId === 'no-auto-git-commit'), false)
    assert.equal(view.probes.some((item) => item.task === 'behavioral'), false)
    assert.equal(view.rules.some((rule) => rule.ruleId === 'no-auto-git-commit'), false)
    assert.equal(JSON.stringify(view).includes('Fix the parser'), false)
  })
})
