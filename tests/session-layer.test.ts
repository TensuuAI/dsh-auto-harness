import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { ReportStore } from '../src/reports/store.ts'
import type { DetectionReport } from '../src/reports/types.ts'
import { automaticProbeCut, resolveProbeCut } from '../src/session/cuts.ts'
import { openProbeFork } from '../src/session/forkHost.ts'
import { inspectorCreateOptions } from '../src/session/inspector.ts'
import { NATIVE_SESSION_DELETE, normalizeRetention, releaseInternalAgents } from '../src/session/lifecycle.ts'
import { SessionRegistry } from '../src/session/registry.ts'
import { HIDDEN_SESSION_ORIGIN } from '../src/session/origin.ts'
import { historyLabel, newestFirst } from '../src/ui/history.tsx'
import { canOpenSessions, modelConfigLine } from '../src/ui/report.tsx'

const closed = [
  { type: 'turn/start', seq: 0 },
  { type: 'user/message', seq: 1, surfaceOp: 'append' },
  { type: 'turn/end', seq: 2 },
]

describe('hidden session layer', () => {
  it('cuts a probe at an exact seq, the latest started event, or the latest completed turn', () => {
    assert.equal(resolveProbeCut(closed, 'exact', 1), 1)
    assert.equal(resolveProbeCut(closed, 'latest-completed'), 2)
    assert.equal(resolveProbeCut([...closed, { type: 'turn/start', seq: 3 }], 'latest-started'), 3)
    assert.equal(resolveProbeCut([...closed, { type: 'user/message', seq: 3, surfaceOp: 'append' }], 'latest-completed'), 2)
    assert.throws(() => resolveProbeCut(closed, 'exact'), /checkpoint/)
    assert.throws(() => resolveProbeCut([{ type: 'turn/start', seq: 0 }], 'latest-completed'), /completed turn/)
    const open = [
      ...closed,
      { type: 'turn/start', seq: 3 },
      { type: 'user/message', seq: 4, surfaceOp: 'append' },
      { type: 'assistant/message', seq: 5 },
    ]
    assert.equal(resolveProbeCut(open, 'latest-completed'), 2)
    assert.equal(automaticProbeCut(open), 5)
    assert.equal(resolveProbeCut(open, 'automatic'), 5)
    assert.equal(automaticProbeCut(closed), 2)
  })

  it('creates an isolated inspector and a hidden probe fork', async () => {
    const created = inspectorCreateOptions({
      sessionId: 'harness-inspector-1',
      parentSessionId: 'session-parent',
      cwd: '/tmp/project',
      provider: 'deepseek',
      model: 'deepseek-flash',
      maxTokens: 1536,
      reasoningEffort: 'high',
    })
    assert.equal(created.meta.origin, HIDDEN_SESSION_ORIGIN)
    assert.equal(created.meta.parentSession, 'session-parent')
    assert.equal(created.meta.cwd, '/tmp/project')
    assert.equal('seed' in created, false)

    let cut = -1
    const probe = await openProbeFork({
      readEvents: async () => closed,
      forkData: async (_parent, _child, at, meta) => {
        cut = at
        assert.equal(meta.origin, 'subagent')
        assert.equal(meta.parentSession, 'session-parent')
        return { forked: true }
      },
      createFromData: async () => ({
        agent: {
          id: 'harness-probe-1',
          followup() {},
          async whenIdle() {},
          cancel() {},
          session: {
            header: { origin: 'subagent', parentSession: 'session-parent' },
            inheritedEventCount: 2,
            deriveMessages: () => [
              { role: 'assistant', content: [{ type: 'text', text: 'inherited answer' }] },
              { role: 'user', content: [{ type: 'text', text: 'What remains?\n\nReply in text only. Do not call a tool.' }] },
              { role: 'assistant', content: [{ type: 'text', text: 'branch answer' }] },
            ],
          },
          model: { current: () => ({ provider: 'deepseek', model: 'deepseek-flash' }) },
        },
        async dispose() {},
      }),
      noteInternal() {},
      takeUsage: () => ({ inputTokens: 3, outputTokens: 1, cacheReadTokens: 2, cacheWriteTokens: 0, totalTokens: null }),
    }, {
      parentSessionId: 'session-parent',
      childSessionId: 'harness-probe-1',
      kind: 'latest-completed',
      provider: 'deepseek',
      model: 'deepseek-flash',
      maxTokens: 1024,
      reasoningEffort: 'high',
    })
    assert.equal(cut, 2)
    const answer = await probe.ask('What remains?')
    assert.equal(answer.text, 'branch answer')
    assert.equal(answer.inheritedEventCount, 2)
    assert.equal(answer.usage?.cacheReadTokens, 2)
  })

  it('fails a probe whose model does not match the snapshot and does not select a model', async () => {
    let disposed = 0
    await assert.rejects(openProbeFork({
      readEvents: async () => closed,
      forkData: async () => ({ forked: true }),
      createFromData: async () => ({
        agent: {
          followup() {},
          async whenIdle() {},
          cancel() {},
          session: { header: { origin: 'subagent', parentSession: 'session-parent' } },
          model: { current: () => ({ provider: 'deepseek', model: 'other-model' }) },
        },
        async dispose() { disposed += 1 },
      }),
      noteInternal() {},
      takeUsage: () => undefined,
    }, {
      parentSessionId: 'session-parent',
      childSessionId: 'harness-probe-2',
      kind: 'latest-completed',
      provider: 'deepseek',
      model: 'deepseek-flash',
      maxTokens: 1024,
    }), /does not match the snapshot/)
    assert.equal(disposed, 1)
  })

  it('releases live agents for temporary and research, and keeps them for debug', async () => {
    const disposed: string[] = []
    const agent = { dispose: async () => { disposed.push('gone') } }
    assert.equal(await releaseInternalAgents('temporary', [agent]), true)
    assert.deepEqual(disposed, ['gone'])
    assert.equal(await releaseInternalAgents('debug', [{ dispose: async () => { disposed.push('kept') } }]), false)
    assert.deepEqual(disposed, ['gone'])
    assert.equal(normalizeRetention('nope'), 'temporary')
    assert.equal(await releaseInternalAgents('research', [agent]), true)
    assert.equal(NATIVE_SESSION_DELETE, 'unavailable')
    const directory = mkdtempSync(join(tmpdir(), 'harness-session-file-'))
    try {
      const sessionFile = join(directory, 'harness-inspector-1.jsonl')
      writeFileSync(sessionFile, '{"session":true}\n')
      assert.equal(await releaseInternalAgents('temporary', [{ dispose: async () => undefined }]), true)
      assert.equal(existsSync(sessionFile), true)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('links a detection record and keeps the link on a reloaded report', () => {
    const registry = new SessionRegistry()
    registry.record({
      parentSessionId: 'session-parent',
      inspectorSessionId: 'harness-inspector-1',
      probeSessionIds: ['harness-probe-1'],
      reportNumber: '#004',
      retention: 'research',
      released: true,
    })
    assert.equal(registry.isInternal('harness-probe-1'), true)
    assert.equal(registry.isInternal('session-parent'), false)
    const report: DetectionReport = {
      reportNumber: '#004',
      sessionId: 'session-parent',
      createdAt: '2026-12-17T04:00:00.000Z',
      statusLabel: '正常',
      triggerNode: '128K',
      compactionCount: 0,
      probeCount: 1,
      qaPairs: [{ question: 'Q', branchAnswer: 'A', ruleBasis: 'Loaded' }],
      findings: [],
      summary: 'Held.',
      recommendation: 'Continue.',
      metrics: {
        branchCacheHitRate: null,
        inputTokens: 1,
        cacheReadTokens: 0,
        outputTokens: 1,
        extraTokens: 2,
        estimatedCostUsd: 0,
        latencyMs: 1,
      },
      retention: 'research',
      released: true,
      inspectorSessionId: 'harness-inspector-1',
      probeSessionIds: ['harness-probe-1'],
      modelProvider: 'deepseek',
      modelName: 'deepseek-flash',
      reasoningEffort: 'high',
      contextTokens: 131072,
      experiment: {
        retention: 'research',
        snapshotId: 'snap-1',
        inspectorSessionId: 'harness-inspector-1',
        probeSessionIds: ['harness-probe-1'],
        inspectorModel: 'deepseek/deepseek-flash',
        inspectorReasoningEffort: 'high',
        probeCount: 1,
      },
    }
    const directory = mkdtempSync(join(tmpdir(), 'harness-report-'))
    const store = new ReportStore(join(directory, 'reports.json'))
    store.append(report)
    const reloaded = new ReportStore(join(directory, 'reports.json')).list()[0]
    assert.equal(reloaded?.retention, 'research')
    assert.equal(reloaded?.inspectorSessionId, 'harness-inspector-1')
    assert.deepEqual(reloaded?.probeSessionIds, ['harness-probe-1'])
    assert.equal(reloaded?.contextTokens, 131072)
    assert.equal(reloaded?.experiment?.snapshotId, 'snap-1')
    assert.deepEqual(newestFirst([
      { reportNumber: '#001' },
      { reportNumber: '#005' },
      { reportNumber: '#003' },
    ]).map((item) => item.reportNumber), ['#005', '#003', '#001'])
    assert.equal(historyLabel({ reportNumber: '#004', trigger: '128K' }, { compaction: '上下文被压缩后', manual: '手动检测' }), '#004 · 128K')
    assert.equal(historyLabel({ reportNumber: '#003', trigger: 'compaction' }, { compaction: '上下文被压缩后', manual: '手动检测' }), '#003 · 上下文被压缩后')
    assert.equal(modelConfigLine({ modelProvider: 'deepseek', modelName: 'deepseek-flash', reasoningEffort: 'high' }), 'deepseek/deepseek-flash · high')
    assert.equal(canOpenSessions({ released: false }), true)
    assert.equal(canOpenSessions({ released: true }), false)
  })
})
