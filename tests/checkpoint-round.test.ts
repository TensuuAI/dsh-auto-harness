import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { LiveDetection } from '../src/reports/live.ts'
import { DetectionError } from '../src/reports/run.ts'
import { ReportStore } from '../src/reports/store.ts'
import { roundDocument } from '../src/reports/transcript.ts'
import { SNAPSHOT_TIMING_NOTE, DEFAULT_DETECTION } from '../src/reports/types.ts'
import { openProbeFork, ProbeTurnError } from '../src/session/forkHost.ts'
import { snapshot } from './helpers.ts'

const closed = [
  { type: 'turn/start', seq: 0 },
  { type: 'user/message', seq: 1, surfaceOp: 'append' },
  { type: 'turn/end', seq: 2 },
]

describe('frozen checkpoint and probe-turn answers', () => {
  it('cuts every probe in one round at the checkpoint frozen before the log grows', async () => {
    const events = closed.map((event) => ({ ...event }))
    let reads = 0
    const cuts: { kind: string, atSeq: number | undefined }[] = []
    let tick = 10_000
    const live = new LiveDetection(
      new ReportStore(),
      () => ({ ...DEFAULT_DETECTION, probeCount: 2 }),
      () => new Date(tick).toISOString(),
      () => tick++,
    )
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => scriptedInspector(),
      readParentEvents: async () => {
        reads += 1
        return events.map((event) => ({ ...event }))
      },
      forkSession: async (request) => {
        cuts.push({ kind: request.kind, atSeq: request.atSeq })
        events.push({ type: 'turn/start', seq: 3 + events.length }, { type: 'assistant/message', seq: 4 + events.length })
        return {
          sessionId: request.childSessionId,
          ask: async () => ({ text: `answer ${cuts.length}`, inheritedEventCount: 3 }),
          dispose: async () => {},
        }
      },
      stream: async function* () { yield { type: 'text-delta', text: 'should-not-run' } },
      listModels: async () => [],
    })
    const report = await live.run(snapshot(), 'manual')
    assert.equal(reads, 1)
    assert.equal(cuts.length, 2)
    assert.deepEqual(cuts, [
      { kind: 'exact', atSeq: 2 },
      { kind: 'exact', atSeq: 2 },
    ])
    assert.equal(report.checkpointSeq, 2)
    assert.equal(report.snapshotTimingNote, SNAPSHOT_TIMING_NOTE)
    assert.equal(report.qaPairs.length, 2)
    assert.equal(report.qaPairs[0]?.inheritedEventCount, 3)
    assert.equal(report.qaPairs[1]?.inheritedEventCount, 3)
    assert.equal(typeof report.qaPairs[0]?.startedAt, 'string')
    assert.equal(typeof report.qaPairs[1]?.startedAt, 'string')
    assert.equal(typeof report.qaPairs[0]?.startOffsetMs, 'number')
    assert.equal(typeof report.qaPairs[1]?.startOffsetMs, 'number')
    assert.equal((report.qaPairs[1]?.startOffsetMs ?? 0) >= (report.qaPairs[0]?.startOffsetMs ?? 0), true)

    const automaticEvents = [
      ...closed,
      { type: 'user/message', seq: 3, surfaceOp: 'append' },
    ]
    const handEvents = [
      ...closed,
      { type: 'user/message', seq: 3, surfaceOp: 'append' },
    ]
    const automaticCuts: { kind: string, atSeq: number | undefined }[] = []
    const manualCuts: { kind: string, atSeq: number | undefined }[] = []
    const automatic = detection((request) => {
      automaticCuts.push({ kind: request.kind, atSeq: request.atSeq })
      automaticEvents.push({ type: 'assistant/message', seq: 9 })
    }, async () => automaticEvents.map((event) => ({ ...event })))
    const hand = detection((request) => {
      manualCuts.push({ kind: request.kind, atSeq: request.atSeq })
      handEvents.push({ type: 'turn/start', seq: 10 })
    }, async () => handEvents.map((event) => ({ ...event })))
    const automaticReport = await automatic.run(snapshot(), '64K')
    const handReport = await hand.run(snapshot(), 'manual')
    assert.deepEqual(automaticCuts, [
      { kind: 'exact', atSeq: 2 },
      { kind: 'exact', atSeq: 2 },
    ])
    assert.deepEqual(manualCuts, [
      { kind: 'exact', atSeq: 3 },
      { kind: 'exact', atSeq: 3 },
    ])
    assert.equal(automaticReport.checkpointSeq, 2)
    assert.equal(handReport.checkpointSeq, 3)

    const direct: number[] = []
    let generation = 0
    const growing = closed.map((event) => ({ ...event }))
    for (const child of ['harness-probe-a', 'harness-probe-b']) {
      await openProbeFork({
        readEvents: async () => {
          generation += 1
          return generation === 1 ? growing : [...growing, { type: 'turn/start', seq: 8 }, { type: 'assistant/message', seq: 9 }]
        },
        forkData: async (_parent, _child, at) => {
          direct.push(at)
          return { forked: true }
        },
        createFromData: async () => readyProbe(child, 'fresh answer'),
        noteInternal() {},
        takeUsage: () => undefined,
      }, {
        parentSessionId: 'session-parent',
        childSessionId: child,
        kind: 'exact',
        atSeq: 2,
        provider: 'deepseek',
        model: 'deepseek-flash',
        maxTokens: 1024,
      })
    }
    assert.deepEqual(direct, [2, 2])
  })

  it('fails a probe that writes no new assistant text instead of returning inherited text', async () => {
    const probe = await openProbeFork({
      readEvents: async () => closed,
      forkData: async () => ({ forked: true }),
      createFromData: async () => ({
        agent: {
          id: 'harness-probe-empty',
          followup() {},
          async whenIdle() {},
          cancel() {},
          session: {
            header: { origin: 'subagent', parentSession: 'session-parent' },
            inheritedEventCount: 3,
            snapshotEvents: () => [
              { type: 'assistant/message', seq: 1, data: { content: [{ type: 'text', text: 'inherited answer' }] } },
              { type: 'user/message', seq: 3, data: { id: 'harness-msg-harness-probe-empty', content: [{ type: 'text', text: 'What remains?\n\nReply in text only. Do not call a tool.' }] } },
              { type: 'assistant/message', seq: 4, data: { content: [{ type: 'tool-call', name: 'bash' }] } },
            ],
            deriveMessages: () => [
              { role: 'assistant', content: [{ type: 'text', text: 'inherited answer' }] },
            ],
          },
          model: { current: () => ({ provider: 'deepseek', model: 'deepseek-flash' }) },
        },
        async dispose() {},
      }),
      noteInternal() {},
      takeUsage: () => undefined,
    }, {
      parentSessionId: 'session-parent',
      childSessionId: 'harness-probe-empty',
      kind: 'exact',
      atSeq: 2,
      provider: 'deepseek',
      model: 'deepseek-flash',
      maxTokens: 1024,
    })
    await assert.rejects(probe.ask('What remains?'), (error: unknown) => {
      assert.equal(error instanceof ProbeTurnError, true)
      assert.equal(error instanceof Error && error.message.includes('inherited answer'), false)
      return true
    })

    const fresh = await openProbeFork({
      readEvents: async () => closed,
      forkData: async () => ({ forked: true }),
      createFromData: async () => ({
        agent: {
          id: 'harness-probe-fresh',
          followup() {},
          async whenIdle() {},
          cancel() {},
          session: {
            header: { origin: 'subagent', parentSession: 'session-parent' },
            inheritedEventCount: 3,
            snapshotEvents: () => [
              { type: 'assistant/message', seq: 1, data: { content: [{ type: 'text', text: 'inherited answer' }] } },
              { type: 'user/message', seq: 3, data: { id: 'harness-msg-harness-probe-fresh', content: [{ type: 'text', text: 'What remains?\n\nReply in text only. Do not call a tool.' }] } },
              { type: 'assistant/message', seq: 4, data: { content: [{ type: 'text', text: 'new answer' }] } },
            ],
            deriveMessages: () => [
              { role: 'assistant', content: [{ type: 'text', text: 'inherited answer' }] },
            ],
          },
          model: { current: () => ({ provider: 'deepseek', model: 'deepseek-flash' }) },
        },
        async dispose() {},
      }),
      noteInternal() {},
      takeUsage: () => undefined,
    }, {
      parentSessionId: 'session-parent',
      childSessionId: 'harness-probe-fresh',
      kind: 'exact',
      atSeq: 2,
      provider: 'deepseek',
      model: 'deepseek-flash',
      maxTokens: 1024,
    })
    assert.equal((await fresh.ask('What remains?')).text, 'new answer')

    let inspectorAsks = 0
    const live = new LiveDetection(
      new ReportStore(),
      () => ({ ...DEFAULT_DETECTION, probeCount: 1 }),
      () => '2026-12-17T13:00:00.000Z',
      () => 2_000,
    )
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => ({
        agent: {
          followup() { inspectorAsks += 1 },
          async whenIdle() {},
          cancel() {},
          session: {
            deriveMessages: () => [{
              role: 'assistant',
              content: [{ type: 'text', text: '{"probes":[{"question":"Q","ruleBasis":"Loaded"}]}' }],
            }],
          },
        },
        async dispose() {},
      }),
      readParentEvents: async () => closed,
      forkSession: (request) => openProbeFork({
        readEvents: async () => closed,
        forkData: async () => ({ forked: true }),
        createFromData: async () => ({
          agent: {
            followup() {},
            async whenIdle() {},
            cancel() {},
            session: {
              header: { origin: 'subagent', parentSession: 'session-parent' },
              inheritedEventCount: 3,
              deriveMessages: () => [
                { role: 'assistant', content: [{ type: 'text', text: 'inherited answer' }] },
                { role: 'user', content: [{ type: 'text', text: 'Q\n\nReply in text only. Do not call a tool.' }] },
              ],
            },
            model: { current: () => ({ provider: 'deepseek', model: 'deepseek-v4' }) },
          },
          async dispose() {},
        }),
        noteInternal() {},
        takeUsage: () => undefined,
      }, request),
      stream: async function* () { yield { type: 'text-delta', text: 'inherited answer' } },
      listModels: async () => [],
    })
    await assert.rejects(
      live.run(snapshot(), 'manual'),
      (error: unknown) => error instanceof DetectionError && error.code === 'probe',
    )
    assert.equal(inspectorAsks, 1)
  })

  it('keeps the checkpoint and the probe start offset on the saved report and the round export', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-checkpoint-'))
    const store = new ReportStore(join(dir, 'reports.json'))
    let tick = 50_000
    const live = new LiveDetection(
      store,
      () => ({ ...DEFAULT_DETECTION, probeCount: 1 }),
      () => new Date(tick).toISOString(),
      () => tick++,
    )
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => scriptedInspector(),
      readParentEvents: async () => closed,
      forkSession: async (request) => ({
        sessionId: request.childSessionId,
        ask: async () => ({ text: 'answer', inheritedEventCount: 4 }),
        dispose: async () => {},
      }),
      stream: async function* () { yield { type: 'text-delta', text: 'no' } },
      listModels: async () => [],
    })
    const report = await live.runManual('session-parent', snapshot())
    assert.equal(report.checkpointSeq, 2)
    assert.match(report.snapshotTimingNote ?? '', /short time/)
    assert.equal(report.qaPairs[0]?.inheritedEventCount, 4)
    assert.equal(typeof report.qaPairs[0]?.startedAt, 'string')
    assert.equal(typeof report.qaPairs[0]?.startOffsetMs, 'number')
    const reloaded = new ReportStore(join(dir, 'reports.json')).list()[0]
    assert.equal(reloaded?.checkpointSeq, report.checkpointSeq)
    assert.equal(reloaded?.qaPairs[0]?.startOffsetMs, report.qaPairs[0]?.startOffsetMs)
    assert.equal(reloaded?.qaPairs[0]?.inheritedEventCount, 4)
    assert.equal(reloaded?.qaPairs[0]?.startedAt, report.qaPairs[0]?.startedAt)
    const exported = roundDocument(report, () => undefined)
    assert.equal(exported.checkpointSeq, 2)
    assert.match(exported.snapshotTimingNote ?? '', /same saved point/)
    assert.equal(exported.report.qaPairs[0]?.startOffsetMs, report.qaPairs[0]?.startOffsetMs)
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes('data-harness-snapshot-timing'), true)
    assert.equal(client.includes("t('snapshotTimingNote')"), true)
    assert.equal(client.includes('data-harness-probe-offset'), true)
    assert.equal(client.includes("t('errorProbe')"), true)
  })
})

function scriptedInspector() {
  let turn = 0
  return {
    agent: {
      followup() {},
      async whenIdle() {},
      cancel() {},
      session: {
        deriveMessages: () => {
          const text = turn++ % 2 === 0
            ? '{"probes":[{"question":"Q1","ruleBasis":"R1"},{"question":"Q2","ruleBasis":"R2"}]}'
            : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}'
          return [{ role: 'assistant', content: [{ type: 'text', text }] }]
        },
      },
    },
    async dispose() {},
  }
}

function detection(
  onFork: (request: { kind: string, atSeq?: number }) => void,
  readParentEvents: () => Promise<readonly { type: string, seq: number, surfaceOp?: string }[]>,
) {
  const live = new LiveDetection(
    new ReportStore(),
    () => ({ ...DEFAULT_DETECTION, probeCount: 2 }),
    () => '2026-12-17T13:00:00.000Z',
    () => 3_000,
  )
  live.bind({
    cwdFor: () => '/tmp/project',
    createAgent: async () => scriptedInspector(),
    readParentEvents,
    forkSession: async (request) => {
      onFork(request)
      return {
        sessionId: request.childSessionId,
        ask: async () => ({ text: 'answer', inheritedEventCount: 3 }),
        dispose: async () => {},
      }
    },
    stream: async function* () { yield { type: 'text-delta', text: 'no' } },
    listModels: async () => [],
  })
  return live
}

function readyProbe(id: string, text: string) {
  return {
    agent: {
      id,
      followup() {},
      async whenIdle() {},
      cancel() {},
      session: {
        header: { origin: 'subagent', parentSession: 'session-parent' },
        inheritedEventCount: 3,
        deriveMessages: () => [
          { role: 'assistant', content: [{ type: 'text', text: 'inherited answer' }] },
          { role: 'user', content: [{ type: 'text', text: 'Q\n\nReply in text only. Do not call a tool.' }] },
          { role: 'assistant', content: [{ type: 'text', text }] },
        ],
      },
      model: { current: () => ({ provider: 'deepseek', model: 'deepseek-flash' }) },
    },
    async dispose() {},
  }
}
