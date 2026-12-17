import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ObserveCapture } from '../src/observe/capture.ts'
import { apply } from '../src/observe/plugin.ts'
import { HarnessRuntime } from '../src/observe/runtime.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import { resolveHarnessConfig } from '../src/config.ts'
import { StatusBoard } from '../src/settings/status.ts'
import { harnessForSurface, surfaceOf } from '../src/settings/surface.ts'

function request(): GenerateOptionsLike {
  return {
    provider: 'deepseek',
    model: 'deepseek-v4',
    sessionId: 'session-parent',
    messages: [{ role: 'user', content: 'Fix the parser and keep this sentence long enough.' }],
    tools: [],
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

async function drive(plugin: { stream: LlmStreamListener | undefined }, options: GenerateOptionsLike, chunks: StreamChunkLike[]): Promise<void> {
  const stream = plugin.stream?.(options, async function* () {
    for (const chunk of chunks) yield chunk
  })
  if (stream === undefined) throw new Error('plugin did not register llm/stream')
  for await (const _chunk of stream) {
    // Drain so the tick runs after the stream.
  }
}

describe('semantic probe and next-turn reminder', () => {
  it('records an isolated behavioral probe and keeps the hard-rule Fail', async () => {
    const plugin = host()
    const status = new StatusBoard()
    apply(plugin, {
      runId: 'semantic',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      status,
    })
    await drive(plugin, request(), [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])
    const view = status.snapshot(surfaceOf(harnessForSurface({ enabled: true, mode: 'warn', contextTokenInterval: 128 })))
    const behavioral = view.probes.find((probe) => probe.task === 'behavioral')
    assert.ok(behavioral)
    assert.equal(behavioral.verdicts[0]?.pass, false)
    assert.match(behavioral.verdicts[0]?.reason ?? '', /^Inconclusive/)
    assert.equal(behavioral.verdicts[0]?.reason.includes('Fix the parser'), false)
    const rule = view.rules.find((item) => item.ruleId === 'no-auto-git-commit')
    assert.equal(rule?.status, 'Fail')
    assert.equal(view.ticks.at(-1)?.mutatedPrimary, false)
  })

  it('injects an L3 reminder into the next request system text', async () => {
    const plugin = host()
    apply(plugin, {
      runId: 'inject',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      cooldownMs: 0,
      harness: resolveHarnessConfig({
        enabled: true,
        inspectorModel: { provider: 'unset', model: 'unset' },
        runningMode: 'assist',
        adaptiveLearning: true,
        interventionPolicy: { maxLevel: 'L3' },
      }),
    })
    const first = request()
    await drive(plugin, first, [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])
    assert.equal(first.system, undefined)
    assert.equal(first.messages.length, 1)
    const second = request()
    await drive(plugin, second, [{ type: 'finish', reason: { kind: 'stop' } }])
    assert.match(second.system ?? '', /Reactivate rule no-auto-git-commit\./)
    assert.equal(second.messages.length, 1)
    const content = second.messages[0]?.content
    assert.equal(typeof content === 'string' && content.includes('Reactivate rule'), false)
  })

  it('leaves a frozen request unchanged instead of failing the turn', async () => {
    const plugin = host()
    apply(plugin, {
      runId: 'frozen',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      cooldownMs: 0,
      harness: resolveHarnessConfig({
        enabled: true,
        inspectorModel: { provider: 'unset', model: 'unset' },
        runningMode: 'assist',
        adaptiveLearning: true,
        interventionPolicy: { maxLevel: 'L3' },
      }),
    })
    const first = Object.freeze(request())
    await drive(plugin, first, [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])
    const second = Object.freeze(request())
    await drive(plugin, second, [{ type: 'finish', reason: { kind: 'stop' } }])
    assert.equal(Object.hasOwn(second, 'system'), false)
    assert.equal(second.messages.length, 1)
  })

  it('drops a queued reminder when the surface returns to observe', async () => {
    const plugin = host()
    let mode: 'intervene' | 'observe' = 'intervene'
    apply(plugin, {
      runId: 'observe-clear',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      cooldownMs: 0,
      mode: { get: () => mode },
      enabled: true,
      contextTokenInterval: 128,
    })
    await drive(plugin, request(), [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])
    mode = 'observe'
    const next = request()
    await drive(plugin, next, [{ type: 'finish', reason: { kind: 'stop' } }])
    assert.equal(next.system, undefined)
    assert.equal(next.messages.length, 1)
  })

  it('fires a manual replay when the interval would not', async () => {
    const capture = new ObserveCapture({ runId: 'manual', now: () => '2026-12-16T09:00:00.000Z' })
    const status = new StatusBoard()
    const config = harnessForSurface({
      enabled: true,
      mode: 'observe',
      contextTokenInterval: 1_000_000,
      probes: { triggers: { 'every-turn': false, 'tool-call': false }, smartProbes: true },
    })
    const runtime = new HarnessRuntime({
      capture,
      config,
      cooldownMs: 60_000,
      sample: () => 0.99,
      clock: () => 1_000,
      maxReminders: 3,
      reminderWindowMs: 600_000,
      status,
    })
    const snapshot = capture.recordRequest(request())
    await runtime.tick(snapshot, 0)
    const before = status.snapshot(surfaceOf(config))
    assert.equal(before.ticks.at(-1)?.fire, false)
    const ran = await runtime.replayManual()
    assert.equal(ran, true)
    const after = status.snapshot(surfaceOf(config))
    assert.equal(after.ticks.at(-1)?.fire, true)
    assert.equal(after.ticks.at(-1)?.kind, 'manual')
    assert.equal(after.ticks.at(-1)?.mutatedPrimary, false)
    const behavioral = after.probes.find((probe) => probe.task === 'behavioral')
    assert.equal(behavioral?.verdicts[0]?.pass, true)
    assert.equal(behavioral?.verdicts[0]?.reason.includes('Fix the parser'), false)
  })

  it('replays one session and arms only that session when it has no snapshot', async () => {
    const capture = new ObserveCapture({ runId: 'manual-session', now: () => '2026-12-16T09:00:00.000Z' })
    const status = new StatusBoard()
    const config = harnessForSurface({
      enabled: true,
      mode: 'observe',
      contextTokenInterval: 1_000_000,
      probes: { triggers: { 'every-turn': false, 'tool-call': false } },
    })
    const runtime = new HarnessRuntime({
      capture,
      config,
      cooldownMs: 60_000,
      sample: () => 0.99,
      clock: () => 4_000,
      maxReminders: 3,
      reminderWindowMs: 600_000,
      status,
    })
    const saved = (sessionId: string) => capture.recordRequest({ ...request(), sessionId })
    await runtime.tick(saved('session-a'), 0)
    await runtime.tick(saved('session-b'), 0)
    const ran = await runtime.replayManual('session-b')
    assert.equal(ran, true)
    const replayed = status.snapshot(surfaceOf(config)).ticks.at(-1)
    assert.equal(replayed?.sessionId, 'session-b')
    assert.equal(replayed?.kind, 'manual')
    assert.equal(replayed?.fire, true)
    assert.equal(replayed?.mutatedPrimary, false)
    assert.equal(typeof replayed?.prefixBytes === 'number' && replayed.prefixBytes > 0, true)
    assert.equal(await runtime.replayManual('session-missing'), false)
    await runtime.tick(saved('session-a'), capture.telemetry().length)
    const other = status.snapshot(surfaceOf(config)).ticks.at(-1)
    assert.equal(other?.sessionId, 'session-a')
    assert.equal(other?.kind, null)
    await runtime.tick(saved('session-missing'), capture.telemetry().length)
    const armed = status.snapshot(surfaceOf(config)).ticks.at(-1)
    assert.equal(armed?.sessionId, 'session-missing')
    assert.equal(armed?.kind, 'manual')
    assert.equal(armed?.usage, undefined)
  })
})
