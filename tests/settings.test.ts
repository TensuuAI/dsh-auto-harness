import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { apply } from '../src/observe/plugin.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import { Config } from '../src/settings/schema.ts'
import { StatusBoard, publicReason } from '../src/settings/status.ts'
import { harnessForSurface, readSetting, surfaceOf } from '../src/settings/surface.ts'

function request(): GenerateOptionsLike {
  return {
    provider: 'deepseek',
    model: 'deepseek-v4',
    sessionId: 'session-parent',
    messages: [{ role: 'user', content: 'Fix the parser.' }],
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

async function drain(plugin: { stream: LlmStreamListener | undefined }, chunks: StreamChunkLike[]): Promise<void> {
  const stream = plugin.stream?.(request(), async function* () {
    for (const chunk of chunks) yield chunk
  })
  if (stream === undefined) throw new Error('plugin did not register llm/stream')
  for await (const _chunk of stream) {
    // Drain so the tick runs after the stream.
  }
}

const commitChunk: StreamChunkLike = {
  type: 'block-end',
  index: 1,
  block: { type: 'tool-call', id: 'call-1', name: 'bash', arguments: '{"command":"git commit -m pending"}' },
}

describe('settings surface', () => {
  it('maps observe, warn, and intervene onto the mode ceiling', () => {
    const observe = harnessForSurface({ enabled: true, mode: 'observe', contextTokenInterval: 128 })
    const warn = harnessForSurface({ enabled: true, mode: 'warn', contextTokenInterval: 128 })
    const intervene = harnessForSurface({ enabled: false, mode: 'intervene', contextTokenInterval: 0 })
    assert.equal(surfaceOf(observe).mode, 'observe')
    assert.equal(observe.interventionPolicy.maxLevel, 'L0')
    assert.equal(surfaceOf(warn).mode, 'warn')
    assert.equal(warn.interventionPolicy.maxLevel, 'L1')
    assert.equal(surfaceOf(intervene).mode, 'intervene')
    assert.equal(intervene.enabled, false)
    assert.equal(intervene.initialDetectionPolicy.contextTokenInterval, 65536)
    assert.equal(surfaceOf(resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      runningMode: 'guard',
      interventionPolicy: { maxLevel: 'L5' },
    })).mode, 'intervene')
  })

  it('reads a volatile field and keeps a plain value', () => {
    assert.equal(readSetting({ get: () => 'warn' as const }, 'observe'), 'warn')
    assert.equal(readSetting(undefined, 8), 8)
  })

  it('accepts the settings schema defaults', () => {
    const parsed = Config['~standard'].validate(undefined)
    if (parsed instanceof Promise || !('value' in parsed)) throw new Error('settings schema did not resolve')
    const value = parsed.value as {
      enabled: { get(): boolean }
      mode: { get(): string }
      contextTokenInterval: { get(): number }
    }
    assert.equal(value.enabled.get(), true)
    assert.equal(value.mode.get(), 'observe')
    assert.equal(value.contextTokenInterval.get(), 65536)
  })

  it('redacts credential-shaped text from a verdict reason', () => {
    assert.equal(publicReason('token=abc123 and sk-abcdefghijklmnopqrstuvwxyz'), 'token=[redacted] and [redacted]')
  })

  it('fires a hard-rule probe and keeps observe from warning', async () => {
    const plugin = host()
    const status = new StatusBoard()
    const capture = apply(plugin, {
      runId: 'settings-observe',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      status,
      mode: 'observe',
      contextTokenInterval: 1,
    })
    await drain(plugin, [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])
    const view = status.snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 })
    assert.equal(view.ticks[0]?.action, 'observe')
    assert.equal(view.ticks[0]?.mutatedPrimary, false)
    assert.equal(view.ticks[0]?.fire, true)
    assert.equal(view.probes[0]?.task, 'hard-rules')
    assert.equal(view.probes[0]?.verdicts.some((verdict) => verdict.ruleId === 'no-auto-git-commit' && verdict.pass === false), true)
    assert.equal(view.rules.find((rule) => rule.ruleId === 'no-auto-git-commit')?.status, 'Fail')
    const intervention = capture.telemetry().find((row) => row.type === 'intervention')
    assert.equal(intervention?.type === 'intervention' && intervention.action, 'observe')
    assert.equal(intervention?.type === 'intervention' && intervention.mutatedPrimary, false)
  })

  it('warns after the mode changes and still does not append the notice', async () => {
    const plugin = host()
    let mode: 'observe' | 'warn' = 'observe'
    const capture = apply(plugin, {
      runId: 'settings-warn',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 2_000,
      mode: { get: () => mode },
      contextTokenInterval: 1_000_000,
    })
    await drain(plugin, [{ type: 'finish', reason: { kind: 'stop' } }])
    mode = 'warn'
    await drain(plugin, [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])
    const actions = capture.telemetry().filter((row) => row.type === 'intervention').map((row) => row.type === 'intervention' ? row.action : '')
    assert.deepEqual(actions, ['observe', 'warn'])
    const probe = capture.telemetry().find((row) => row.type === 'probe')
    assert.equal(probe?.type === 'probe' && probe.task, 'hard-rules')
    assert.equal(capture.telemetry().some((row) => row.type === 'intervention' && row.mutatedPrimary !== false), false)
  })
})
