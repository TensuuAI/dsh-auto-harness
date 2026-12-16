import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { apply } from '../src/observe/plugin.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import type { HarnessNotice } from '../src/observe/runtime.ts'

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

async function commitStream(plugin: { stream: LlmStreamListener | undefined }): Promise<void> {
  const stream = plugin.stream?.(request(), async function* () {
    yield {
      type: 'block-end',
      index: 1,
      block: { type: 'tool-call', id: 'call-1', name: 'bash', arguments: '{"command":"git commit -m pending"}' },
    } satisfies StreamChunkLike
    yield { type: 'finish', reason: { kind: 'stop' } }
  })
  if (stream === undefined) throw new Error('plugin did not register llm/stream')
  for await (const _chunk of stream) {
    // Drain so the harness tick runs after the captured call.
  }
}

describe('harness plugin', () => {
  it('warns from an intercepted commit without changing the request', async () => {
    const plugin = host()
    const notices: HarnessNotice[] = []
    const original = request()
    const capture = apply(plugin, {
      runId: 'plugin-observe',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      onNotice: (notice) => { notices.push(notice) },
    })
    await commitStream(plugin)
    assert.equal(notices[0]?.action, 'warn')
    assert.equal(notices[0]?.mutatedPrimary, false)
    assert.equal(original.messages.length, 1)
    const intervention = capture.telemetry().find((row) => row.type === 'intervention')
    assert.equal(intervention?.type, 'intervention')
    assert.equal(intervention?.type === 'intervention' && intervention.mutatedPrimary, false)
    assert.equal(intervention?.type === 'intervention' && intervention.action, 'warn')
    const probe = capture.telemetry().find((row) => row.type === 'probe')
    assert.equal(probe?.type === 'probe' && probe.task, 'hard-rules')
    assert.equal(capture.telemetry().some((row) => row.type === 'rule_verdict' && row.ruleId === 'no-auto-git-commit' && row.pass === false), true)
  })

  it('records a reminder in assist mode and does not append it to the session', async () => {
    const plugin = host()
    const notices: HarnessNotice[] = []
    const capture = apply(plugin, {
      runId: 'plugin-assist',
      now: () => '2026-12-16T09:00:00.000Z',
      clock: () => 1_000,
      cooldownMs: 0,
      maxReminders: 3,
      harness: resolveHarnessConfig({
        enabled: true,
        inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
        runningMode: 'assist',
        adaptiveLearning: true,
        interventionPolicy: { maxLevel: 'L3' },
      }),
      onNotice: (notice) => { notices.push(notice) },
    })
    await commitStream(plugin)
    assert.equal(notices[0]?.action, 'intervene')
    const row = capture.telemetry().find((item) => item.type === 'intervention')
    assert.equal(row?.type === 'intervention' && row.action, 'intervene')
    assert.equal(row?.type === 'intervention' && row.mutatedPrimary, false)
    assert.equal(capture.telemetry().some((item) => item.type === 'trigger' && item.kind === 'risk-adaptive'), true)
  })
})
