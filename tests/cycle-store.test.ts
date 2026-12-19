import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'node:test'
import { budgetStatus, metricsFrom } from '../src/reports/cost.ts'
import { evaluateNodes } from '../src/reports/nodes.ts'
import { ReportStore } from '../src/reports/store.ts'
import type { DetectionReport } from '../src/reports/types.ts'

function report(sessionId: string, triggerNode: string, compactionCount: number, extra: number): DetectionReport {
  return {
    sessionId, triggerNode, compactionCount, reportNumber: '#001', createdAt: '2026-12-18T23:36:40.585Z',
    statusLabel: '正常', probeCount: 0, qaPairs: [], findings: [], summary: '', recommendation: '',
    metrics: metricsFrom({
      branch: [{ inputTokens: extra, outputTokens: 0, cacheReadTokens: 200, cacheWriteTokens: 0, totalTokens: extra + 200 }],
      inspector: [], latencyMs: 100,
    }),
  }
}

it('deduplicates per cycle, keeps the first post-compaction baseline and ignores late results', () => {
  const store = new ReportStore()
  function check(cycle: number, tokens: number) {
    const state = store.observeCycle('a', cycle, tokens, true)!
    return evaluateNodes(tokens, '128K,192K,80%', 256000, state.nodes, state.baseline)
  }
  assert.equal(check(0, 128000).candidate, '128K')
  store.append(report('a', '128K', 0, 10))
  assert.equal(check(0, 128000).reason, 'already-fired')
  for (const cycle of [1, 2, 3]) {
    assert.equal(check(cycle, 100000).next, '128K')
    assert.equal(store.compactionEdge('a', cycle), true)
    store.append(report('a', 'compaction', cycle, 5))
    assert.equal(store.compactionEdge('a', cycle), false)
    store.append(report('a', '192K', cycle - 1, 4))
    assert.equal(check(cycle, 128000).candidate, '128K')
    store.append(report('a', '128K', cycle, 10))
    assert.equal(check(cycle, 128000).candidate, undefined)
  }
  assert.equal(check(4, 145000).reason, 'covered-by-compaction')
  store.append(report('a', 'compaction', 4, 5))
  assert.equal(check(4, 149000).next, '192K')
  assert.equal(check(4, 205000).candidate, '80%')
  store.append(report('a', '80%', 4, 20))
  assert.equal(check(4, 192000).reason, 'covered-by-higher-node')
  assert.equal(store.observeCycle('a', 3, 205000, true), undefined)
  assert.equal(store.observeCycle('a', 5, 100000, false)?.pending, false)
  assert.equal(check(5, 128000).candidate, '128K')
})

it('restores 100 independent sessions, cumulative failed usage and per-session retention', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cycle-history-')), 'reports.json')
  const reports = Array.from({ length: 100 }, (_, i) => report(String(i), '128K', 0, 10))
  const fired = reports.map(({ sessionId }) => ({ sessionId, nodes: ['128K'], compaction: 0 }))
  writeFileSync(file, JSON.stringify({ v: 1, reports, fired }))
  const store = new ReportStore(file)
  for (let i = 0; i < 33; i++) store.append({ ...report('0', 'manual', 0, 2), reportNumber: store.reserveNumber() })
  store.recordFailure('0', report('0', 'manual', 0, 3).metrics, true)
  const restored = new ReportStore(file)
  assert.equal(restored.list().length, 99 + 32)
  for (const { sessionId } of reports) assert.deepEqual(restored.firedNodes(sessionId), ['128K'])
  assert.deepEqual(restored.counts('0'), { manual: 33, size: 1, compaction: 0 })
  assert.equal(restored.detectionUsage('0').extraTokens, 79)
  assert.equal(restored.detectionUsage('0').totalTokens, 7079)
  restored.pruneOlderThan(Date.parse('2026-12-19T00:00:00Z'))
  const cleaned = new ReportStore(file)
  assert.equal(cleaned.list().length, 0)
  assert.equal(cleaned.nextNumber(), '#035')
  assert.deepEqual(cleaned.detectionUsage('0'), restored.detectionUsage('0'))
})

it('migrates a partial v1 history without re-adding the retained reports or stale nodes', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cycle-migration-')), 'reports.json')
  const reports = [22252, 9580, 15088].map((extra, i) => ({ ...report('s', 'compaction', i + 1, extra), contextTokens: 100234 }))
  writeFileSync(file, JSON.stringify({ v: 1, reports, fired: [{ sessionId: 's', nodes: ['128K'], compaction: 3 }], spent: [{ sessionId: 's', extraTokens: 52932 }] }))
  for (let i = 0; i < 2; i++) {
    const store = new ReportStore(file)
    const usage = store.detectionUsage('s')
    assert.deepEqual(usage, { extraTokens: 52932, totalTokens: null, estimatedCostUsd: null, complete: true })
    const primary = { uncachedTokens: 1274740, totalTokens: 47315963, estimatedCostUsd: null, complete: true }
    assert.equal(budgetStatus(primary, usage, 0.05).state, 'available')
    assert.deepEqual(store.counts('s'), { manual: 0, compaction: 3, size: 1 })
    assert.deepEqual(store.observeCycle('s', 3, 128000, true), { baseline: 100234, pending: false, nodes: [] })
    assert.equal(store.list()[2]?.metrics.extraUncachedTokenRatio, null)
  }
})
