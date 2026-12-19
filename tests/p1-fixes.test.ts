import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { ObserveCapture } from '../src/observe/capture.ts'
import { HarnessRuntime } from '../src/observe/runtime.ts'
import type { GenerateOptionsLike, StreamChunkLike } from '../src/observe/types.ts'
import { sessionCostStatuses } from '../src/reports/cost.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { DetectionError } from '../src/reports/run.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION, type DetectionReport } from '../src/reports/types.ts'
import { harnessForSurface } from '../src/settings/surface.ts'
import { snapshot } from './helpers.ts'

const NOW = '2026-12-17T12:00:00.000Z'

function blankReport(sessionId: string, extraTokens: number, createdAt = NOW): DetectionReport {
  return {
    reportNumber: '#000',
    sessionId,
    createdAt,
    statusLabel: '正常',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 1,
    qaPairs: [{ question: 'Q', branchAnswer: 'A', ruleBasis: 'R' }],
    findings: [],
    summary: 'Held.',
    recommendation: 'Keep the loaded instruction.',
    metrics: {
      branchCacheHitRate: null,
      inputTokens: extraTokens,
      cacheReadTokens: 0,
      outputTokens: 0,
      extraTokens,
      estimatedCostUsd: 0,
      latencyMs: 1,
    },
  }
}

function scriptedAgent(recommendation = 'Continue.') {
  let turn = 0
  return {
    agent: {
      followup() {},
      async whenIdle() {},
      cancel() {},
      session: {
        deriveMessages: () => {
          const text = turn++ % 2 === 0
            ? '{"probes":[{"question":"Q","ruleBasis":"Loaded rule"}]}'
            : `{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":${JSON.stringify(recommendation)}}`
          return [{ role: 'assistant', content: [{ type: 'text', text }] }]
        },
      },
    },
    async dispose() {},
  }
}

describe('P1 fixes', () => {
  it('retries a compaction when the check fails and commits it only after success', async () => {
    const store = new ReportStore()
    let calls = 0
    const live = new LiveDetection(store, () => ({ ...DEFAULT_DETECTION, probeCount: 1 }), () => NOW, () => 1)
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => {
        calls += 1
        if (calls === 1) throw new Error('down')
        return scriptedAgent()
      },
      stream: async function* () { yield { type: 'text-delta', text: 'answer' } },
      listModels: async () => [],
    })
    const seen = snapshot({ compaction: { summaryCount: 0, surfaceReplaceGeneration: 0, activeCompactionId: 'cmp' } })
    const next = snapshot({ compaction: { summaryCount: 1, surfaceReplaceGeneration: 0, activeCompactionId: 'cmp' } })
    await live.runAutomatic(seen)
    await assert.rejects(live.runAutomatic(next))
    assert.equal(store.list().some((report) => report.triggerNode === 'compaction'), false)
    assert.equal(store.compactionEdge('session-parent', 1), true)
    await live.runAutomatic(next)
    assert.equal(store.list().filter((report) => report.triggerNode === 'compaction').length, 1)
    assert.equal(store.compactionEdge('session-parent', 1), false)
  })

  it('rejects a hand check when that switch is off', async () => {
    const live = new LiveDetection(new ReportStore(), () => ({ ...DEFAULT_DETECTION, detectManual: false }), () => NOW, () => 1)
    await assert.rejects(
      live.runManual('session-parent', snapshot()),
      (error: unknown) => error instanceof DetectionError && error.code === 'manual',
    )
  })

  it('keeps spent tokens after reports are trimmed and after they expire', () => {
    const directory = mkdtempSync(join(tmpdir(), 'harness-spent-'))
    const path = join(directory, 'reports.json')
    const store = new ReportStore(path)
    for (let index = 0; index < 33; index += 1) {
      const report = blankReport('session-parent', 10, new Date(Date.parse(NOW) + index).toISOString())
      report.reportNumber = store.reserveNumber()
      store.append(report)
    }
    assert.equal(store.list().length, 32)
    assert.equal(store.spentExtraTokens('session-parent'), 330)
    const removed = store.pruneOlderThan(Date.parse(NOW) + 100_000)
    assert.equal(removed > 0, true)
    assert.equal(store.spentExtraTokens('session-parent'), 330)
    const reloaded = new ReportStore(path)
    assert.equal(reloaded.spentExtraTokens('session-parent'), 330)
    const rows = sessionCostStatuses({
      cap: 0.05,
      reports: reloaded.list(),
      primaryBySession: new Map([['session-parent', { uncachedTokens: 100, totalTokens: 10_000, complete: true, estimatedCostUsd: null }]]),
      ticks: [{ sessionId: 'session-parent', prefixBytes: 400 }],
      spentBySession: reloaded.spentBySession(),
    })
    assert.equal(rows[0]?.spentExtraTokens, 330)
    assert.equal(rows[0]?.costCapReached, true)
  })

  it('leaves a corrupt reports file in place', () => {
    const directory = mkdtempSync(join(tmpdir(), 'harness-corrupt-'))
    const path = join(directory, 'reports.json')
    writeFileSync(path, '{', { mode: 0o600 })
    const store = new ReportStore(path)
    assert.equal(store.loadError(), 'unreadable')
    const report = blankReport('session-parent', 4)
    report.reportNumber = '#001'
    store.append(report)
    assert.equal(readFileSync(path, 'utf8'), '{')
    const wrong = join(directory, 'wrong.json')
    writeFileSync(wrong, '{"v":99,"reports":[]}\n', { mode: 0o600 })
    const other = new ReportStore(wrong)
    assert.equal(other.loadError(), 'unreadable')
    other.append(report)
    assert.equal(readFileSync(wrong, 'utf8'), '{"v":99,"reports":[]}\n')
  })

  it('runs a check for a second session while the first session is still checking', async () => {
    const store = new ReportStore()
    let releaseFirst: () => void = () => undefined
    const gate = new Promise<void>((resolve) => { releaseFirst = resolve })
    let firstEntered = false
    const live = new LiveDetection(store, () => ({ ...DEFAULT_DETECTION, probeCount: 1, tokenNodes: '' }), () => NOW, () => 1)
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async (input) => {
        if (input.parentSessionId === 'session-a') {
          firstEntered = true
          await gate
        }
        return scriptedAgent(input.parentSessionId)
      },
      stream: async function* () { yield { type: 'text-delta', text: 'answer' } },
      listModels: async () => [],
    })
    const quiet = { summaryCount: 0, surfaceReplaceGeneration: 0, activeCompactionId: 'cmp' }
    const moved = { summaryCount: 1, surfaceReplaceGeneration: 0, activeCompactionId: 'cmp' }
    await live.runAutomatic(snapshot({ sessionId: 'session-a', compaction: quiet }))
    await live.runAutomatic(snapshot({ sessionId: 'session-b', compaction: quiet }))
    const first = live.runAutomatic(snapshot({ sessionId: 'session-a', compaction: moved }))
    const deadline = Date.now() + 2_000
    while (!firstEntered) {
      if (Date.now() >= deadline) throw new Error('first session did not start')
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    await live.runAutomatic(snapshot({ sessionId: 'session-b', compaction: moved }))
    assert.equal(store.list().some((report) => report.sessionId === 'session-b' && report.triggerNode === 'compaction'), true)
    assert.equal(store.list().some((report) => report.sessionId === 'session-a'), false)
    releaseFirst()
    await first
    assert.equal(store.list().some((report) => report.sessionId === 'session-a' && report.triggerNode === 'compaction'), true)
  })

  it('puts the attention recommendation on the next request and leaves stream chunks unchanged', async () => {
    const capture = new ObserveCapture({ runId: 'remind', now: () => NOW })
    const runtime = new HarnessRuntime({
      capture,
      config: harnessForSurface({
        enabled: true,
        mode: 'intervene',
        contextTokenInterval: 1_000_000,
        probes: { triggers: { 'every-turn': false, 'tool-call': false } },
      }),
      cooldownMs: 60_000,
      sample: () => 0.99,
      clock: () => 1,
      maxReminders: 3,
      reminderWindowMs: 600_000,
    })
    runtime.queueAttentionReminder('Keep the loaded instruction.')
    const request: GenerateOptionsLike = {
      provider: 'deepseek',
      model: 'deepseek-v4',
      sessionId: 'session-parent',
      system: 'Base.',
      messages: [{ role: 'user', content: 'Continue the work that is already underway in this session.' }],
      tools: [],
    }
    const prepared = runtime.prepare(request)
    assert.equal(prepared.injected, true)
    assert.match(request.system ?? '', /Keep the loaded instruction\./)
    assert.equal((request.system ?? '').includes('Reactivate rule'), false)
    const source: StreamChunkLike[] = [
      { type: 'tool-call', id: 'call-1', name: 'bash' },
      { type: 'finish', reason: { kind: 'tool-calls' } },
    ]
    const seen: StreamChunkLike[] = []
    for await (const chunk of runtime.follow((async function* () {
      for (const chunk of source) yield chunk
    })(), snapshot(), 0)) seen.push(chunk)
    assert.deepEqual(seen, source)

    const observe = new HarnessRuntime({
      capture,
      config: harnessForSurface({ enabled: true, mode: 'observe', contextTokenInterval: 1_000_000 }),
      cooldownMs: 60_000,
      sample: () => 0.99,
      clock: () => 1,
      maxReminders: 3,
      reminderWindowMs: 600_000,
    })
    observe.queueAttentionReminder('Keep the loaded instruction.')
    const plain: GenerateOptionsLike = {
      provider: 'deepseek',
      model: 'deepseek-v4',
      sessionId: 'session-parent',
      messages: [{ role: 'user', content: 'Continue the work that is already underway in this session.' }],
      tools: [],
    }
    observe.prepare(plain)
    assert.equal(plain.system, undefined)
  })
})
