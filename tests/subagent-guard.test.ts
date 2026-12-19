import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { apply } from '../src/observe/plugin.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import { DetectionError } from '../src/reports/run.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { isHarnessSessionId, isUserSubagentSession, OwnedSessionLedger } from '../src/session/owned.ts'
import { StatusBoard } from '../src/settings/status.ts'
import { snapshot } from './helpers.ts'

describe('subagent detection and the anti-loop guard', () => {
  it('treats a main-session child as a user subagent and a harness session as internal', () => {
    assert.equal(isUserSubagentSession({
      id: 'child-of-main',
      origin: 'subagent',
      parentSession: 'session-main',
    }), true)
    assert.equal(isUserSubagentSession({
      id: 'harness-inspector-1',
      origin: 'subagent',
      parentSession: 'session-main',
    }), false)
    assert.equal(isUserSubagentSession({
      id: 'child-of-plugin',
      origin: 'subagent',
      parentSession: 'harness-probe-1',
    }), false)
    assert.equal(isUserSubagentSession({ id: 'session-main' }), false)
    assert.equal(isHarnessSessionId('harness-probe-1'), true)
    assert.equal(isHarnessSessionId('child-of-main'), false)
  })

  it('checks a user subagent and never checks a plugin inspector or probe again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-owned-'))
    const ledgerPath = join(dir, 'owned-sessions.json')
    try {
      const created: string[] = []
      const store = new ReportStore()
      const settings = () => ({ ...DEFAULT_DETECTION, extraCostCap: 0, tokenNodes: '1', probeCount: 1, detectCompaction: false })
      const live = new LiveDetection(store, settings, () => '2026-12-17T03:00:00.000Z', () => 1_000, new OwnedSessionLedger(ledgerPath))
      live.bind(ports(created, async (sessionId) => {
        await live.runAutomatic(snapshot({ sessionId }))
      }))
      await live.runAutomatic(snapshot({ sessionId: 'child-of-main' }))
      const reports = store.list()
      assert.equal(reports.length, 1)
      assert.equal(reports[0]?.sessionId, 'child-of-main')
      assert.equal(reports[0]?.inspectorSessionId?.startsWith('harness-inspector-'), true)
      assert.equal(reports[0]?.probeSessionIds?.[0]?.startsWith('harness-probe-'), true)
      assert.equal(created.length, 1)
      assert.equal(isUserSubagentSession({ id: 'child-of-main', origin: 'subagent', parentSession: 'session-main' }), true)
      const inspectorId = reports[0]?.inspectorSessionId ?? ''
      const probeId = reports[0]?.probeSessionIds?.[0] ?? ''
      await live.runAutomatic(snapshot({ sessionId: inspectorId }))
      await live.runAutomatic(snapshot({ sessionId: probeId }))
      assert.equal(created.length, 1)
      await assert.rejects(
        live.runManual(inspectorId, undefined),
        (error: unknown) => error instanceof DetectionError && error.code === 'inspector',
      )

      const restarted = new LiveDetection(
        new ReportStore(),
        settings,
        () => '2026-12-17T04:00:00.000Z',
        () => 2_000,
        new OwnedSessionLedger(ledgerPath),
      )
      let restartedCreates = 0
      restarted.bind(ports([], async () => { restartedCreates += 1 }))
      assert.equal(restarted.isInternalSession(inspectorId), true)
      assert.equal(restarted.isInternalSession(probeId), true)
      assert.equal(restarted.isInternalSession('child-of-main'), false)
      await restarted.runAutomatic(snapshot({ sessionId: inspectorId }))
      await restarted.runAutomatic(snapshot({ sessionId: probeId }))
      assert.equal(restartedCreates, 0)

      const prefixOnly = new LiveDetection(new ReportStore(), settings, () => '2026-12-17T05:00:00.000Z', () => 3_000)
      let prefixCreates = 0
      prefixOnly.bind(ports([], async () => { prefixCreates += 1 }))
      await prefixOnly.runAutomatic(snapshot({ sessionId: 'harness-inspector-after-restart' }))
      await prefixOnly.runAutomatic(snapshot({ sessionId: 'harness-probe-after-restart' }))
      assert.equal(prefixCreates, 0)

      live.claimHidden('probe', 'custom-owned-session')
      assert.equal(statSync(ledgerPath).mode & 0o777, 0o600)
      const fromLedger = new LiveDetection(
        new ReportStore(),
        settings,
        () => '2026-12-17T06:00:00.000Z',
        () => 4_000,
        new OwnedSessionLedger(ledgerPath),
      )
      assert.equal(fromLedger.isInternalSession('custom-owned-session'), true)
      await assert.rejects(
        fromLedger.run(snapshot({ sessionId: 'custom-owned-session' }), 'manual'),
        (error: unknown) => error instanceof DetectionError && error.code === 'inspector',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('observes a user subagent turn and skips plugin sessions and their children', async () => {
    const status = new StatusBoard()
    const sessions = new Map<string, { header: { origin: string, parentSession: string } }>([
      ['child-of-main', { header: { origin: 'subagent', parentSession: 'session-main' } }],
      ['child-of-plugin', { header: { origin: 'subagent', parentSession: 'harness-inspector-parent' } }],
    ])
    const plugin = host(sessions)
    apply(plugin, {
      status,
      clock: () => 10_000,
      now: () => '2026-12-17T00:00:00.000Z',
      cleanupEnabled: false,
    })
    await drain(plugin, 'child-of-main')
    await drain(plugin, 'harness-inspector-live')
    await drain(plugin, 'harness-probe-live')
    await drain(plugin, 'child-of-plugin')
    const ids = status.snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 }).ticks.map((tick) => tick.sessionId)
    assert.deepEqual(ids, ['child-of-main'])
  })

  it('still records a normal turn when the session service is not injected', async () => {
    const status = new StatusBoard()
    const plugin = host(new Map())
    Object.defineProperty(plugin, 'sessions', {
      get() {
        throw new Error('cannot get property "sessions" without inject')
      },
    })
    apply(plugin, {
      status,
      clock: () => 10_000,
      now: () => '2026-12-17T00:00:00.000Z',
      cleanupEnabled: false,
    })
    await drain(plugin, 'session-main')
    const ids = status.snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 }).ticks.map((tick) => tick.sessionId)
    assert.deepEqual(ids, ['session-main'])
  })
})

function ports(created: string[], duringCreate: (sessionId: string) => Promise<void>) {
  let turn = 0
  return {
    cwdFor: () => '/tmp/project',
    createAgent: async (input: { sessionId: string }) => {
      created.push(input.sessionId)
      await duringCreate(input.sessionId)
      return {
        agent: {
          followup() {},
          async whenIdle() {},
          cancel() {},
          session: {
            deriveMessages: () => [{
              role: 'assistant',
              content: [{
                type: 'text',
                text: turn++ % 2 === 0
                  ? '{"probes":[{"question":"Q","ruleBasis":"Loaded rule"}]}'
                  : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}',
              }],
            }],
          },
        },
        async dispose() {},
      }
    },
    readParentEvents: async () => [
      { type: 'turn/start', seq: 0 },
      { type: 'user/message', seq: 1, surfaceOp: 'append' },
      { type: 'turn/end', seq: 2 },
    ],
    forkSession: async (request: { childSessionId: string }) => ({
      sessionId: request.childSessionId,
      ask: async () => ({ text: 'answer' }),
      dispose: async () => {},
    }),
    stream: async function* () {
      yield { type: 'text-delta', text: 'answer' }
    },
    listModels: async () => [],
  }
}

function host(sessions: Map<string, { header: { origin: string, parentSession: string } }>): ObserveHost & { stream?: LlmStreamListener } {
  const state: ObserveHost & { stream?: LlmStreamListener, sessions: { get(id: string): { header: { origin: string, parentSession: string } } | undefined } } = {
    sessions: { get: (id) => sessions.get(id) },
    on(event: 'llm/stream' | 'session/event', listener: LlmStreamListener | SessionEventListener): () => void {
      if (event === 'llm/stream') state.stream = listener as LlmStreamListener
      return () => undefined
    },
  }
  return state
}

async function drain(plugin: { stream?: LlmStreamListener }, sessionId: string): Promise<void> {
  const request: GenerateOptionsLike = {
    provider: 'deepseek',
    model: 'deepseek-v4',
    sessionId,
    messages: [{ role: 'user', content: 'Check the child conversation.' }],
    tools: [],
  }
  const chunks: StreamChunkLike[] = [{ type: 'finish', reason: { kind: 'stop' } }]
  const stream = plugin.stream?.(request, async function* () {
    for (const chunk of chunks) yield chunk
  })
  if (stream === undefined) throw new Error('plugin did not register llm/stream')
  for await (const _chunk of stream) {
    // Drain so the turn can be recorded.
  }
}
