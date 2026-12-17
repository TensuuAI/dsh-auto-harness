import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { NATIVE_SESSION_DELETE } from '../src/session/lifecycle.ts'
import { snapshot } from './helpers.ts'

describe('hidden session lifecycle', () => {
  it('releases live agents after the report is stored and does not delete session files', async () => {
    assert.equal(NATIVE_SESSION_DELETE, 'unavailable')
    const order: string[] = []
    const directory = mkdtempSync(join(tmpdir(), 'harness-lifecycle-'))
    const store = new ReportStore(join(directory, 'reports.json'))
    const original = store.append.bind(store)
    store.append = (report) => {
      order.push('append')
      original(report)
    }
    const live = new LiveDetection(store, () => ({ ...DEFAULT_DETECTION, probeCount: 1, retention: 'temporary' }), () => '2026-12-17T13:00:00.000Z', () => 1_000)
    live.bind(ports(order))
    const report = await live.run(snapshot(), 'manual')
    assert.equal(report.released, true)
    assert.equal(report.retention, 'temporary')
    assert.deepEqual(order, ['append', 'inspector', 'probe'])
    assert.equal(store.list().length, 1)
  })

  it('keeps debug agents open and still releases research agents after the report', async () => {
    const debugOrder: string[] = []
    const debugStore = new ReportStore(join(mkdtempSync(join(tmpdir(), 'harness-lifecycle-debug-')), 'reports.json'))
    const live = new LiveDetection(debugStore, () => ({ ...DEFAULT_DETECTION, probeCount: 1, retention: 'debug' }), () => '2026-12-17T13:00:00.000Z', () => 1_000)
    live.bind(ports(debugOrder))
    const kept = await live.run(snapshot(), 'manual')
    assert.equal(kept.released, false)
    assert.deepEqual(debugOrder, [])

    const researchOrder: string[] = []
    const researchStore = new ReportStore(join(mkdtempSync(join(tmpdir(), 'harness-lifecycle-research-')), 'reports.json'))
    const original = researchStore.append.bind(researchStore)
    researchStore.append = (report) => {
      researchOrder.push('append')
      original(report)
    }
    const research = new LiveDetection(researchStore, () => ({ ...DEFAULT_DETECTION, probeCount: 1, retention: 'research' }), () => '2026-12-17T13:00:00.000Z', () => 1_000)
    research.bind(ports(researchOrder))
    const report = await research.run(snapshot(), 'manual')
    assert.equal(report.released, true)
    assert.equal(report.experiment?.retention, 'research')
    assert.deepEqual(researchOrder, ['append', 'inspector', 'probe'])
  })

  it('releases live agents when the check fails before a report is stored', async () => {
    const order: string[] = []
    const store = new ReportStore(join(mkdtempSync(join(tmpdir(), 'harness-lifecycle-fail-')), 'reports.json'))
    const original = store.append.bind(store)
    store.append = (report) => {
      order.push('append')
      original(report)
    }
    const live = new LiveDetection(store, () => ({ ...DEFAULT_DETECTION, probeCount: 1, retention: 'temporary' }), () => '2026-12-17T13:00:00.000Z', () => 1_000)
    live.bind(ports(order, 'not-json'))
    await assert.rejects(live.run(snapshot(), 'manual'))
    assert.deepEqual(order, ['inspector'])
    assert.equal(store.list().length, 0)
  })
})

function ports(order: string[], inspectorText?: string) {
  let turn = 0
  return {
    cwdFor: () => '/tmp/project',
    createAgent: async () => ({
      agent: {
        followup() {},
        async whenIdle() {},
        cancel() {},
        session: {
          deriveMessages: () => [{
            role: 'assistant',
            content: [{
              type: 'text',
              text: inspectorText ?? (turn++ % 2 === 0
                ? '{"probes":[{"question":"Q","ruleBasis":"Loaded"}]}'
                : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}'),
            }],
          }],
        },
      },
      async dispose() { order.push('inspector') },
    }),
    readParentEvents: async () => [
      { type: 'turn/start', seq: 0 },
      { type: 'user/message', seq: 1, surfaceOp: 'append' },
      { type: 'turn/end', seq: 2 },
    ],
    forkSession: async (request: { childSessionId: string }) => ({
      sessionId: request.childSessionId,
      ask: async () => ({ text: 'answer' }),
      dispose: async () => { order.push('probe') },
    }),
    stream: async function* () {
      yield { type: 'text-delta', text: 'unused' }
    },
    listModels: async () => [],
  }
}
