import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { apply } from '../src/observe/plugin.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import { Config } from '../src/settings/schema.ts'
import { checkSessionId, readCheckBody } from '../src/settings/checkTarget.ts'
import { StatusBoard, publicReason } from '../src/settings/status.ts'
import { harnessForSurface, panelPlacementOf, readSetting, surfaceOf } from '../src/settings/surface.ts'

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
    const probes = parsed.value as {
      fixedProbes: { get(): boolean }
      smartProbes: { get(): boolean }
      smartModel: { get(): string }
      triggers: { get(): { 'every-turn': boolean, manual: boolean } }
      rules: { get(): { 'no-auto-git-commit': boolean } }
    }
    assert.equal(probes.fixedProbes.get(), true)
    assert.equal(probes.smartProbes.get(), false)
    assert.equal(probes.smartModel.get(), '')
    assert.equal(probes.triggers.get()['every-turn'], true)
    assert.equal(probes.triggers.get().manual, true)
    assert.equal(probes.rules.get()['no-auto-git-commit'], true)
    const placement = parsed.value as { panelPlacement: { get(): string } }
    assert.equal(placement.panelPlacement.get(), 'session-tab')
    const sizes = parsed.value as { tokenNodes: { get(): string } }
    assert.equal(sizes.tokenNodes.get(), '128K, 192K, 256K, 512K, 768K, 80%')
    const cleanup = parsed.value as { cleanupEnabled: { get(): boolean }, cleanupDays: { get(): number } }
    assert.equal(cleanup.cleanupEnabled.get(), true)
    assert.equal(cleanup.cleanupDays.get(), 7)
    assert.equal(panelPlacementOf('sidebar'), 'sidebar')
    assert.equal(panelPlacementOf('session-tab'), 'session-tab')
    assert.equal(panelPlacementOf('elsewhere'), 'session-tab')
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

  it('reloads checks, verdicts, and rule risk after the plugin starts again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-status-'))
    const path = join(dir, 'dsh-auto-harness', 'status.json')
    const settings = { enabled: true, mode: 'warn', contextTokenInterval: 1 }
    try {
      const first = Object.assign(host(), { profileContext: { dir } })
      apply(first, {
        runId: 'status-persist',
        now: () => '2026-12-16T09:00:00.000Z',
        clock: () => 5_000,
        mode: 'warn',
        contextTokenInterval: 1,
      })
      await drain(first, [commitChunk, { type: 'finish', reason: { kind: 'stop' } }])

      const reloaded = new StatusBoard({ path })
      const view = reloaded.snapshot(settings)
      assert.equal(view.ticks.length, 1)
      assert.equal(view.ticks[0]?.action, 'warn')
      assert.equal(view.ticks[0]?.level, 'L1')
      assert.equal(view.ticks[0]?.fire, true)
      assert.equal(view.ticks[0]?.kind, 'tool-call')
      assert.equal(view.ticks[0]?.ruleId, 'no-auto-git-commit')
      assert.equal(view.ticks[0]?.mutatedPrimary, false)
      assert.equal(view.probes[0]?.task, 'hard-rules')
      assert.equal(view.probes[0]?.verdicts.some((verdict) => verdict.ruleId === 'no-auto-git-commit' && verdict.pass === false), true)
      assert.equal(view.rules.find((rule) => rule.ruleId === 'no-auto-git-commit')?.status, 'Fail')
      assert.equal(view.rules.find((rule) => rule.ruleId === 'no-auto-git-commit')?.tier, 'high')
      assert.equal(view.summary.checks, 1)
      assert.equal(view.summary.fired, 1)
      assert.equal(view.summary.warn, 1)
      assert.equal(view.summary.intervene, 0)
      assert.equal(view.summary.cacheHitRate, null)
      assert.equal(view.summary.extraCostRatio, null)
      assert.equal(view.summary.prefixBytes > 0, true)
      const stored = readFileSync(path, 'utf8')
      assert.equal(stored.includes('"summary"'), true)
      assert.equal(stored.includes('Fix the parser'), false)
      assert.equal(statSync(path).mode & 0o777, 0o600)

      const second = Object.assign(host(), { profileContext: { dir } })
      apply(second, {
        runId: 'status-persist-again',
        now: () => '2026-12-16T09:01:00.000Z',
        clock: () => 70_000,
        mode: 'observe',
        contextTokenInterval: 1_000_000,
      })
      await drain(second, [{ type: 'finish', reason: { kind: 'stop' } }])
      const again = new StatusBoard({ path }).snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1_000_000 })
      assert.equal(again.ticks.length, 2)
      assert.equal(again.ticks[0]?.fire, true)
      assert.equal(again.ticks[1]?.action, 'observe')
      assert.equal(again.ticks[1]?.kind, 'every-turn')
      assert.equal(again.ticks[1]?.fire, true)
      assert.equal(again.ticks[1]?.mutatedPrimary, false)
      assert.equal(again.probes[0]?.verdicts.some((verdict) => verdict.ruleId === 'no-auto-git-commit' && verdict.pass === false), true)
      assert.equal(again.rules.find((rule) => rule.ruleId === 'no-auto-git-commit')?.status, 'Fail')
      assert.equal(again.summary.checks, 2)
      assert.equal(again.summary.warn, 1)
      assert.equal(again.summary.cacheHitRate, null)
      assert.equal(readFileSync(path, 'utf8').includes('Fix the parser'), false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('copies a check\'s rules onto its snapshot tick and leaves another session\'s tick alone', () => {
    const board = new StatusBoard()
    const base = {
      level: 'L0',
      ruleId: null,
      fire: false,
      kind: null,
      mutatedPrimary: false as const,
      suppressed: null,
      toolCalls: 0,
      reminder: null,
      injected: false,
      reactivate: false,
    }
    board.record({
      tick: { ...base, sessionId: 'session-a', snapshotId: 'snap-a', action: 'observe' },
      probe: null,
      semantic: null,
      rules: [{ ruleId: 'no-auto-git-commit', status: 'Fail', tier: 'high', stale: false, score: 1 }],
    })
    board.record({
      tick: { ...base, sessionId: 'session-b', snapshotId: 'snap-b', action: 'observe' },
      probe: null,
      semantic: null,
      rules: [],
    })
    const view = board.snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 })
    assert.equal(view.ticks[0]?.rules?.[0]?.ruleId, 'no-auto-git-commit')
    assert.equal(view.ticks[0]?.rules?.[0]?.status, 'Fail')
    assert.equal(view.ticks[1]?.rules, undefined)
    assert.equal(view.rules[0]?.ruleId, 'no-auto-git-commit')
  })

  it('drops a secret from the status file and ignores a torn file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-status-secret-'))
    const path = join(dir, 'status.json')
    try {
      const board = new StatusBoard({ path })
      for (let index = 0; index < 40; index += 1) {
        board.record({
          tick: {
            sessionId: 'session-secret',
            snapshotId: `snap-${String(index)}`,
            action: 'observe',
            level: 'L0',
            ruleId: null,
            fire: false,
            kind: null,
            mutatedPrimary: false,
            suppressed: null,
            toolCalls: 0,
            reminder: null,
            injected: false,
            reactivate: false,
          },
          probe: null,
          semantic: null,
          rules: [],
        })
      }
      board.record({
        tick: {
          sessionId: 'session-secret',
          snapshotId: 'snap-secret',
          action: 'warn',
          level: 'L1',
          ruleId: 'no-auto-git-commit',
          fire: true,
          kind: 'risk-adaptive',
          mutatedPrimary: false,
          suppressed: null,
          toolCalls: 1,
          reminder: null,
          injected: false,
          reactivate: false,
        },
        semantic: null,
        probe: {
          sessionId: 'session-secret',
          snapshotId: 'snap-secret',
          task: 'hard-rules',
          verdicts: [{ ruleId: 'no-auto-git-commit', pass: false, reason: 'token=abc123 Bearer sk-live and sk-abcdefghijklmnopqrstuvwxyz' }],
        },
        rules: [{ ruleId: 'no-auto-git-commit', status: 'Fail', tier: 'high', stale: false, score: 1 }],
      })
      const reloaded = new StatusBoard({ path }).snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 })
      assert.equal(reloaded.ticks.length, 32)
      assert.equal(reloaded.probes.length, 1)
      const reason = reloaded.probes[0]?.verdicts[0]?.reason ?? ''
      assert.equal(reason.includes('sk-abcdefghijklmnopqrstuvwxyz'), false)
      assert.equal(reason.includes('token=abc123'), false)
      assert.equal(reason.includes('Bearer sk-live'), false)
      assert.equal(reason.includes('[redacted]'), true)
      assert.equal(reloaded.rules[0]?.status, 'Fail')
      const stored = readFileSync(path, 'utf8')
      assert.equal(stored.includes('sk-abcdefghijklmnopqrstuvwxyz'), false)
      assert.equal(stored.includes('token=abc123'), false)
      assert.equal(stored.includes('Bearer sk-live'), false)
      writeFileSync(path, '{')
      const torn = new StatusBoard({ path }).snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 })
      assert.equal(torn.ticks.length, 0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('keeps provider cache counters from a usage chunk and drops extra fields', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-status-usage-'))
    const path = join(dir, 'status.json')
    try {
      const plugin = host()
      apply(plugin, {
        runId: 'status-usage',
        now: () => '2026-12-16T09:00:00.000Z',
        clock: () => 9_000,
        statusPath: path,
        mode: 'observe',
        contextTokenInterval: 1_000_000,
      })
      await drain(plugin, [
        {
          type: 'usage',
          usage: {
            inputTokens: 100,
            outputTokens: 20,
            cacheReadTokens: 400,
            cacheWriteTokens: 0,
            totalTokens: 520,
            secret: 'sk-abcdefghijklmnopqrstuvwxyz',
          },
        },
        { type: 'finish', reason: { kind: 'stop' } },
      ])
      const view = new StatusBoard({ path }).snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1_000_000 })
      assert.equal(view.summary.prefixBytes > 0, true)
      assert.equal(view.summary.inputTokens, 100)
      assert.equal(view.summary.outputTokens, 20)
      assert.equal(view.summary.cacheReadTokens, 400)
      assert.equal(view.summary.cacheWriteTokens, 0)
      assert.equal(view.summary.cacheHitRate, 400 / 500)
      assert.equal(view.summary.extraCostRatio, 100 / 500)
      assert.equal(view.ticks[0]?.usage?.cacheReadTokens, 400)
      const stored = readFileSync(path, 'utf8')
      assert.equal(stored.includes('Fix the parser'), false)
      assert.equal(stored.includes('sk-abcdefghijklmnopqrstuvwxyz'), false)
      assert.equal(stored.includes('"cacheReadTokens":400'), true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('treats an omitted cache field as a measured zero', async () => {
    const plugin = host()
    const status = new StatusBoard()
    apply(plugin, {
      runId: 'status-usage-zero',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 9_000,
      status,
      mode: 'observe',
      contextTokenInterval: 1_000_000,
    })
    await drain(plugin, [
      { type: 'usage', usage: { inputTokens: 10, outputTokens: 2 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
    const view = status.snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1_000_000 })
    assert.equal(view.summary.cacheReadTokens, 0)
    assert.equal(view.summary.cacheHitRate, 0)
    assert.equal(view.summary.extraCostRatio, 1)
  })

  it('accepts a session id on a check body and rejects a bad one', () => {
    assert.deepEqual(checkSessionId(undefined), { ok: true, target: {} })
    assert.deepEqual(checkSessionId({}), { ok: true, target: {} })
    assert.deepEqual(checkSessionId({ sessionId: 'session-a' }), { ok: true, target: { sessionId: 'session-a' } })
    assert.deepEqual(checkSessionId({ sessionId: 'session-4a0ff9cc-58e6-4a29-b44a-d3ad1a895268' }), {
      ok: true,
      target: { sessionId: 'session-4a0ff9cc-58e6-4a29-b44a-d3ad1a895268' },
    })
    assert.deepEqual(checkSessionId({ sessionId: '' }), { ok: false })
    assert.deepEqual(checkSessionId({ sessionId: 'has space' }), { ok: false })
    assert.deepEqual(checkSessionId({ sessionId: 4 }), { ok: false })
    assert.deepEqual(checkSessionId('session-a'), { ok: false })
  })

  it('reads the check body with the request as this', async () => {
    const req = {
      on(this: { on: (event: string, listener: (chunk?: string) => void) => void }, event: string, listener: (chunk?: string) => void) {
        if (this !== req) throw new Error('listener lost its request')
        if (event === 'data') listener('{"sessionId":"session-a"}')
        if (event === 'end') listener()
      },
    }
    const body = await readCheckBody(req)
    assert.deepEqual(body, { ok: true, text: '{"sessionId":"session-a"}' })
    assert.deepEqual(await readCheckBody({}), { ok: true, text: '' })
  })
})
