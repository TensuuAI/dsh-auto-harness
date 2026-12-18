import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { ReportStore } from '../src/reports/store.ts'
import type { DetectionReport } from '../src/reports/types.ts'

function catalog(name: 'en' | 'zh') {
  return JSON.parse(readFileSync(new URL(`../locale/${name}.json`, import.meta.url), 'utf8')) as {
    strings: Record<string, string>
  }
}

function sampleReport(overrides: Partial<DetectionReport> = {}): DetectionReport {
  return {
    reportNumber: '#033',
    sessionId: 'session-a',
    createdAt: '2026-12-18T06:26:35.803Z',
    statusLabel: '正常',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 1,
    probeTemplate: 'lightweight',
    qaPairs: [{ question: 'Q?', branchAnswer: 'A', ruleBasis: 'R' }],
    findings: [],
    summary: 'Summary.',
    recommendation: 'Nothing.',
    metrics: {
      branchCacheHitRate: 0.8,
      inputTokens: 10,
      cacheReadTokens: 20,
      outputTokens: 5,
      extraTokens: 15,
      estimatedCostUsd: 0.0001,
      latencyMs: 10,
    },
    ...overrides,
  }
}

describe('panel and history display fixes', () => {
  it('keeps a dedicated empty-findings string apart from the empty-session copy', () => {
    const en = catalog('en').strings
    const zh = catalog('zh').strings
    assert.equal(en.emptyFindings, 'No findings in this check')
    assert.equal(zh.emptyFindings, '本次未发现异常')
    assert.notEqual(en.emptyFindings, en.empty)
    assert.notEqual(zh.emptyFindings, zh.empty)
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes("t('emptyFindings')"), true)
    assert.equal(client.includes("data-harness-empty-findings"), true)
    // Empty findings must not reuse the session-empty string.
    assert.equal(/findings[\s\S]{0,120}length === 0[\s\S]{0,80}t\('empty'\)/.test(client), false)
    assert.equal(client.includes("t('empty')"), true) // still used for no-report states
  })

  it('puts a dock-style timestamp on the collapsed history label', () => {
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes('function historyLabel(t, report)'), true)
    assert.equal(client.includes('reportClock(report && report.createdAt)'), true)
    assert.equal(client.includes('clock.length > 0 ? `${base} · ${clock}` : base'), true)
  })

  it('builds the monitor strategy line from the latest report, not live settings', () => {
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes('function strategyLine(t, report, settings)'), true)
    assert.equal(client.includes('function reportProbeTemplate(report)'), true)
    assert.equal(client.includes('strategyLine(t, report, settings)'), true)
    assert.equal(
      client.includes("typeof settings.probeTemplate === 'string' ? `${templateLabel(t, settings.probeTemplate)} · ${settings.probeCount ?? 3}` : t('notMeasured')"),
      false,
    )
  })

  it('persists probeTemplate on saved reports so the panel can reload it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-probe-template-'))
    const path = join(dir, 'reports.json')
    const store = new ReportStore(path)
    store.append(sampleReport())
    const listed = new ReportStore(path).list()[0]
    assert.equal(listed?.probeTemplate, 'lightweight')
    assert.equal(listed?.probeCount, 1)
  })
})
