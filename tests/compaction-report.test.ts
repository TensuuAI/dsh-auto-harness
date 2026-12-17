import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { ObserveCapture } from '../src/observe/capture.ts'
import { apply } from '../src/observe/plugin.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, SessionLike, StreamChunkLike } from '../src/observe/types.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION, type DetectionReport } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

const SESSION = 'session-parent'
const NOW = '2026-12-17T09:40:00.000Z'

function summaryEvent(seq: number, compactionId?: string): { type: string, seq: number, data: { compactionId?: string } } {
  return {
    type: 'compaction/summary',
    seq,
    data: compactionId === undefined ? {} : { compactionId },
  }
}

describe('compaction summary count', () => {
  it('counts a restored compaction/summary once, including when the live event arrives later', () => {
    const capture = new ObserveCapture({ runId: 'run-compact', now: () => NOW })
    const log = [summaryEvent(5, 'cmp-restored')]
    const session: SessionLike = {
      id: SESSION,
      snapshotEvents: () => log,
    }
    capture.recordEvent(session, { type: 'step/start', seq: 8, data: { turn: 4, step: 1 } })
    capture.recordRequest({
      provider: 'deepseek',
      model: 'deepseek-v4',
      sessionId: SESSION,
      messages: [{ role: 'user', content: 'done' }],
      tools: [],
    })
    assert.equal(capture.latest()?.compaction.summaryCount, 1)
    assert.equal(capture.latest()?.compaction.activeCompactionId, 'cmp-restored')
    capture.recordEvent(session, summaryEvent(5, 'cmp-restored'))
    capture.recordRequest({
      provider: 'deepseek',
      model: 'deepseek-v4',
      sessionId: SESSION,
      messages: [{ role: 'user', content: 'done' }],
      tools: [],
    })
    assert.equal(capture.latest()?.compaction.summaryCount, 1)
  })

  it('counts a live compaction/summary that the session log cannot show', () => {
    const capture = new ObserveCapture({ runId: 'run-compact', now: () => NOW })
    const session: SessionLike = { id: SESSION }
    capture.recordEvent(session, summaryEvent(5))
    capture.recordEvent(session, summaryEvent(5))
    capture.recordRequest({
      provider: 'deepseek',
      model: 'deepseek-v4',
      sessionId: SESSION,
      messages: [{ role: 'user', content: 'done' }],
      tools: [],
    })
    assert.equal(capture.latest()?.compaction.summaryCount, 1)
  })
})

describe('compaction report', () => {
  it('writes one compaction report when the extra-cost cap is already spent', async () => {
    const store = new ReportStore()
    store.append(spentReport(SESSION))
    assert.equal(store.compactionEdge(SESSION, 0), false)
    const live = new LiveDetection(
      store,
      () => ({ ...DEFAULT_DETECTION, tokenNodes: '1', probeCount: 1, extraCostCap: 0.05 }),
      () => NOW,
      () => 1_000,
    )
    live.bind(ports())
    const shot = snapshot({ sessionId: SESSION })
    await live.runAutomatic(shot)
    await live.runAutomatic(shot)
    const compaction = store.list().filter((report) => report.triggerNode === 'compaction')
    assert.equal(compaction.length, 1)
    assert.equal(compaction[0]?.sessionId, SESSION)
    assert.equal(compaction[0]?.compactionCount, 1)
    assert.equal(store.list().some((report) => report.triggerNode === '1'), false)
  })

  it('fires one compaction report after compaction/summary and a completed turn', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-compact-'))
    const reportsPath = join(dir, 'dsh-auto-harness', 'reports.json')
    try {
      mkdirSync(join(dir, 'dsh-auto-harness'), { recursive: true })
      writeFileSync(reportsPath, `${JSON.stringify({
        v: 1,
        reports: [spentReport(SESSION)],
        fired: [{ sessionId: SESSION, nodes: ['2K'], compaction: 0 }],
      })}\n`, { mode: 0o600 })
      const log = [summaryEvent(5, 'cmp-live')]
      const main: SessionLike & { header: { cwd: string } } = {
        id: SESSION,
        header: { cwd: '/tmp/project' },
        snapshotEvents: () => log,
      }
      const sessions = new Map<string, { header: { cwd?: string, parentSession?: string }, snapshotEvents?: () => readonly unknown[] }>([
        [SESSION, main],
        ['child-of-plugin', { header: { cwd: '/tmp/project', parentSession: 'harness-inspector-owned' } }],
      ])
      const plugin = host(dir, sessions)
      const capture = apply(plugin, {
        probeCount: 1,
        extraCostCap: 0.05,
        tokenNodes: '1',
        detectCompaction: true,
        cleanupEnabled: false,
        clock: () => Date.parse(NOW),
      })
      plugin.event?.(main, summaryEvent(5, 'cmp-live'))
      plugin.event?.(main, { type: 'step/start', seq: 9, data: { turn: 14, step: 1 } })
      let passthrough = 0
      await drain(plugin, 'child-of-plugin', () => { passthrough += 1 })
      await drain(plugin, 'harness-inspector-owned')
      assert.equal(passthrough, 1)
      assert.equal(compactionReports(readReports(reportsPath)).length, 0)
      await drain(plugin, SESSION)
      await waitFor(() => compactionReports(readReports(reportsPath)).length === 1)
      const mainShots = capture.snapshotLog().filter((item) => item.sessionId === SESSION)
      assert.equal(mainShots[0]?.compaction.summaryCount, 1)
      assert.equal(mainShots[0]?.compaction.activeCompactionId, 'cmp-live')
      await drain(plugin, SESSION)
      await new Promise((resolve) => setTimeout(resolve, 100))
      const reports = compactionReports(readReports(reportsPath))
      assert.equal(reports.length, 1)
      assert.equal(reports[0]?.sessionId, SESSION)
      assert.equal(reports[0]?.compactionCount, 1)
      const saved = JSON.parse(readFileSync(reportsPath, 'utf8')) as { fired?: { sessionId?: string, compaction?: number }[] }
      assert.equal(saved.fired?.find((row) => row.sessionId === SESSION)?.compaction, 1)
      assert.equal(mainShots.length, 1)
      assert.equal(capture.snapshotLog().filter((item) => item.sessionId === SESSION).length, 2)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

function spentReport(sessionId: string): DetectionReport {
  return {
    reportNumber: '#001',
    sessionId,
    createdAt: NOW,
    statusLabel: 'held',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 1,
    qaPairs: [{ question: 'Q', branchAnswer: 'A', ruleBasis: 'R' }],
    findings: [],
    summary: 'Earlier check.',
    recommendation: 'Continue.',
    metrics: {
      branchCacheHitRate: null,
      inputTokens: 10_000_000,
      cacheReadTokens: 0,
      outputTokens: 1,
      extraTokens: 10_000_000,
      estimatedCostUsd: 1,
      latencyMs: 1,
    },
  }
}

function ports() {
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
              text: turn++ % 2 === 0
                ? '{"probes":[{"question":"Q","ruleBasis":"Loaded rule"}]}'
                : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}',
            }],
          }],
        },
      },
      async dispose() {},
    }),
    stream: async function* () {
      yield { type: 'text-delta', text: 'answer' }
    },
    listModels: async () => [],
  }
}

function host(
  dir: string,
  sessions: Map<string, { header: { cwd?: string, parentSession?: string }, snapshotEvents?: () => readonly unknown[] }>,
): ObserveHost & { stream?: LlmStreamListener, event?: SessionEventListener } {
  const state: ObserveHost & {
    stream?: LlmStreamListener
    event?: SessionEventListener
    inject: (deps: readonly string[], callback: (scope: object) => void) => void
    sessions: { get(id: string): { header: { cwd?: string, parentSession?: string }, snapshotEvents?: () => readonly unknown[] } | undefined }
    profileContext: { dir: string }
  } = {
    sessions: { get: (id) => sessions.get(id) },
    profileContext: { dir },
    inject(_deps, callback) {
      callback({
        llm: { stream: ports().stream, listProviders: () => [], listModels: async () => [] },
        agents: { create: ports().createAgent },
        sessions: state.sessions,
      })
    },
    on(event: string, listener: LlmStreamListener | SessionEventListener): () => void {
      if (event === 'llm/stream') state.stream = listener as LlmStreamListener
      if (event === 'session/event') state.event = listener as SessionEventListener
      return () => undefined
    },
  }
  return state
}

async function drain(
  plugin: { stream?: LlmStreamListener },
  sessionId: string,
  onNext?: () => void,
): Promise<void> {
  const request: GenerateOptionsLike = {
    provider: 'deepseek',
    model: 'deepseek-v4',
    sessionId,
    messages: [{ role: 'user', content: 'Reply with the single word done.' }],
    tools: [],
  }
  const stream = plugin.stream?.(request, async function* () {
    onNext?.()
    const chunks: StreamChunkLike[] = [{ type: 'finish', reason: { kind: 'stop' } }]
    for (const chunk of chunks) yield chunk
  })
  if (stream === undefined) throw new Error('plugin did not register llm/stream')
  for await (const _chunk of stream) {
    // Drain so the turn can be recorded.
  }
}

function readReports(path: string): DetectionReport[] {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as { reports?: DetectionReport[] }
  return parsed.reports ?? []
}

function compactionReports(reports: readonly DetectionReport[]): DetectionReport[] {
  return reports.filter((report) => report.triggerNode === 'compaction')
}

async function waitFor(ready: () => boolean): Promise<void> {
  const deadline = Date.now() + 3_000
  while (!ready()) {
    if (Date.now() >= deadline) throw new Error('timed out waiting for the compaction report')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}
