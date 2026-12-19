import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  isBogusContextTokens,
  isBogusRatio,
  LEGACY_CONTEXT_CEILING,
  LEGACY_RATIO_CEILING,
  sanitizeDetectionReport,
  sanitizeDetectionReports,
} from '../src/reports/sanitize.ts'
import { ReportStore } from '../src/reports/store.ts'
import { readFileSync as readClient } from 'node:fs'

function sample(overrides: Record<string, unknown> = {}) {
  return {
    reportNumber: '#024',
    sessionId: 'session-a',
    createdAt: '2026-12-18T04:00:00.000Z',
    statusLabel: '正常',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 1,
    qaPairs: [{ question: 'Q', ruleBasis: 'R', branchAnswer: 'A' }],
    findings: [{ title: 'T', detail: 'D' }],
    summary: 'Summary text.',
    recommendation: 'Do nothing.',
    metrics: {
      branchCacheHitRate: 0.88,
      inputTokens: 100,
      cacheReadTokens: 400,
      outputTokens: 20,
      extraTokens: 1469,
      extraUncachedTokenRatio: 81.611,
      estimatedCostUsd: 0.0003,
      estimatedCostRatio: 123.45,
      pricingSource: 'published-fallback' as const,
      latencyMs: 10,
    },
    contextTokens: 724_286,
    ...overrides,
  }
}

describe('legacy report sanitization', () => {
  it('flags stub ratios and JSONL-sized context lengths', () => {
    assert.equal(isBogusRatio(LEGACY_RATIO_CEILING), false)
    assert.equal(isBogusRatio(LEGACY_RATIO_CEILING + 0.01), true)
    assert.equal(isBogusRatio(81.6), true)
    // Short sessions can legitimately land past 2× (and higher for cost share).
    assert.equal(isBogusRatio(2.5), false)
    assert.equal(isBogusRatio(7.8), false)
    assert.equal(isBogusContextTokens(LEGACY_CONTEXT_CEILING - 1), false)
    assert.equal(isBogusContextTokens(LEGACY_CONTEXT_CEILING), true)
  })

  it('keeps a legitimate short-session ratio that is above 200%', () => {
    const short = sample({
      reportNumber: '#040',
      contextTokens: 1_000,
      metrics: {
        branchCacheHitRate: 0.5,
        inputTokens: 800,
        cacheReadTokens: 200,
        outputTokens: 400,
        extraTokens: 2_330,
        extraUncachedTokenRatio: 2.33,
        estimatedCostUsd: 0.0005,
        estimatedCostRatio: 3.89,
        pricingSource: 'published-fallback',
        latencyMs: 10,
      },
    })
    const { report, changed } = sanitizeDetectionReport(short as never)
    assert.equal(changed, false)
    assert.equal(report.metrics.extraUncachedTokenRatio, 2.33)
    assert.equal(report.metrics.estimatedCostRatio, 3.89)
    assert.equal(report.contextTokens, 1_000)
  })

  it('nulls impossible ratios and drops JSONL contextTokens without touching extraTokens', () => {
    const { report, changed } = sanitizeDetectionReport(sample() as never)
    assert.equal(changed, true)
    assert.equal(report.metrics.extraUncachedTokenRatio, null)
    assert.equal(report.metrics.estimatedCostRatio, null)
    assert.equal(report.contextTokens, undefined)
    assert.equal(report.metrics.extraTokens, 1469)
    assert.equal(report.metrics.estimatedCostUsd, 0.0003)
    assert.equal(sanitizeDetectionReport(report).changed, false)
  })

  it('leaves a sane modern report alone', () => {
    const modern = sample({
      reportNumber: '#028',
      contextTokens: 11_666,
      metrics: {
        branchCacheHitRate: 0.877,
        inputTokens: 960,
        cacheReadTokens: 4608,
        outputTokens: 408,
        extraTokens: 1368,
        extraUncachedTokenRatio: 0.117,
        estimatedCostUsd: 0.000313,
        estimatedCostRatio: 0.192,
        pricingSource: 'published-fallback',
        latencyMs: 12,
      },
    })
    const { changed } = sanitizeDetectionReport(modern as never)
    assert.equal(changed, false)
  })

  it('scrubs bogus rows when the report store loads and persists the cleanup', () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-sanitize-'))
    const path = join(dir, 'reports.json')
    writeFileSync(path, `${JSON.stringify({
      v: 1,
      reports: [sample(), sample({
        reportNumber: '#028',
        contextTokens: 11_666,
        metrics: {
          branchCacheHitRate: 0.877,
          inputTokens: 960,
          cacheReadTokens: 4608,
          outputTokens: 408,
          extraTokens: 1368,
          extraUncachedTokenRatio: 0.117,
          estimatedCostUsd: 0.000313,
          estimatedCostRatio: 0.192,
          pricingSource: 'published-fallback',
          latencyMs: 12,
        },
      })],
      fired: [],
      spent: [{ sessionId: 'session-a', extraTokens: 2837 }],
    })}\n`)
    const store = new ReportStore(path)
    const listed = store.list()
    assert.equal(listed[0]?.metrics.extraUncachedTokenRatio, null)
    assert.equal(listed[0]?.metrics.estimatedCostRatio, null)
    assert.equal(listed[0]?.contextTokens, undefined)
    assert.equal(listed[1]?.metrics.extraUncachedTokenRatio, null)
    assert.equal(listed[1]?.metrics.estimatedCostRatio, null)
    assert.equal(listed[1]?.metrics.estimatedCostUsd, 0.000313)
    assert.equal(listed[1]?.contextTokens, 11_666)
    assert.equal(store.spentExtraTokens('session-a'), 2837)
    const saved = JSON.parse(readFileSync(path, 'utf8')) as { reports: { metrics: { extraUncachedTokenRatio: unknown }, contextTokens?: number }[] }
    assert.equal(saved.reports[0]?.metrics.extraUncachedTokenRatio, null)
    assert.equal('contextTokens' in (saved.reports[0] ?? {}), false)
  })

  it('keeps the panel on latest-check KPIs and shows a session-total line', () => {
    const batch = sanitizeDetectionReports([sample() as never, sample({ reportNumber: '#025', metrics: {
      branchCacheHitRate: 0.88,
      inputTokens: 100,
      cacheReadTokens: 400,
      outputTokens: 20,
      extraTokens: 1855,
      extraUncachedTokenRatio: 103.05,
      estimatedCostUsd: 0.0004,
      estimatedCostRatio: 163.5,
      pricingSource: 'published-fallback',
      latencyMs: 10,
    }, contextTokens: 724_355 }) as never])
    assert.equal(batch.changed, true)
    assert.equal(batch.reports.every((row) => row.metrics.extraUncachedTokenRatio === null), true)

    const client = readClient(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes('function latestUsageMetrics'), true)
    assert.equal(client.includes('data-harness-session-total'), true)
    assert.equal(client.includes("t('sessionTotal')"), true)
    assert.equal(client.includes('latestUsageMetrics(report).uncached'), true)
    assert.equal(client.includes('sessionCostRow(status, sessionId)?.extraUncachedTokenRatio, t(\'notMeasured\')), \'uncached\')'), false)
  })
})
