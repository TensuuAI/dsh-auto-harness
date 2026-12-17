import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { apply } from '../src/observe/plugin.ts'
import type { ObserveHost } from '../src/observe/types.ts'
import { CLEANUP_INTERVAL_MS, DAY_MS, cleanupCutoffMs, runResultCleanup, startResultCleanup } from '../src/reports/cleanup.ts'
import { ReportStore } from '../src/reports/store.ts'
import type { DetectionReport } from '../src/reports/types.ts'
import { StatusBoard, type StatusNote } from '../src/settings/status.ts'

const NOW = Date.parse('2026-12-17T00:00:00.000Z')

describe('scheduled cleanup of detection results', () => {
  it('drops records older than the cutoff and keeps recent and undated ones', () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-cleanup-cutoff-'))
    const reportsPath = join(dir, 'reports.json')
    const statusPath = join(dir, 'status.json')
    try {
      const cutoff = cleanupCutoffMs(NOW, 7)
      assert.equal(cutoff, NOW - 7 * DAY_MS)
      const reports = new ReportStore(reportsPath)
      reports.append(report(new Date(cutoff - 1).toISOString(), 'old'))
      reports.append(report(new Date(cutoff).toISOString(), 'edge'))
      reports.append(report('not-a-date', 'undated-report'))
      const status = new StatusBoard({ path: statusPath })
      status.record(note('old-note', cutoff - 1))
      status.record(note('kept-note', cutoff))
      status.record(note('undated-note'))
      const removed = runResultCleanup({ reports, status, enabled: true, days: 7, nowMs: NOW })
      assert.deepEqual(removed, { removedReports: 1, removedNotes: 1 })
      const keptReports = new ReportStore(reportsPath).list()
      assert.deepEqual(keptReports.map((item) => item.sessionId), ['edge', 'undated-report'])
      const keptNotes = new StatusBoard({ path: statusPath }).snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 })
      assert.deepEqual(keptNotes.ticks.map((tick) => tick.sessionId), ['kept-note', 'undated-note'])
      assert.equal(statSync(reportsPath).mode & 0o777, 0o600)
      assert.equal(statSync(statusPath).mode & 0o777, 0o600)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('leaves the files alone when cleanup is turned off', () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-cleanup-off-'))
    const reportsPath = join(dir, 'reports.json')
    const statusPath = join(dir, 'status.json')
    try {
      const reports = new ReportStore(reportsPath)
      reports.append(report('2026-12-01T00:00:00.000Z', 'old'))
      const status = new StatusBoard({ path: statusPath })
      status.record(note('old-note', Date.parse('2026-12-01T00:00:00.000Z')))
      const beforeReports = readFileSync(reportsPath, 'utf8')
      const beforeStatus = readFileSync(statusPath, 'utf8')
      const removed = runResultCleanup({ reports, status, enabled: false, days: 7, nowMs: NOW })
      assert.deepEqual(removed, { removedReports: 0, removedNotes: 0 })
      assert.equal(readFileSync(reportsPath, 'utf8'), beforeReports)
      assert.equal(readFileSync(statusPath, 'utf8'), beforeStatus)
      assert.equal(new ReportStore(reportsPath).list().length, 1)
      assert.equal(new StatusBoard({ path: statusPath }).snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 }).ticks.length, 1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('prunes on plugin startup and stops the timer when the plugin is disposed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-cleanup-start-'))
    try {
      const reports = new ReportStore(join(dir, 'dsh-auto-harness', 'reports.json'))
      reports.append(report('2026-12-01T00:00:00.000Z', 'old'))
      reports.append(report('2026-12-16T00:00:00.000Z', 'recent'))
      const status = new StatusBoard({ path: join(dir, 'dsh-auto-harness', 'status.json') })
      status.record(note('old-note', Date.parse('2026-12-01T00:00:00.000Z')))
      status.record(note('recent-note', Date.parse('2026-12-16T00:00:00.000Z')))
      let dispose: (() => void) | undefined
      const host: ObserveHost = {
        profileContext: { dir },
        effect(setup: () => () => void) {
          dispose = setup()
        },
        on() {
          return () => undefined
        },
      } as ObserveHost
      apply(host, { clock: () => NOW, cleanupIntervalMs: 30 })
      assert.equal(typeof dispose, 'function')
      const kept = new ReportStore(join(dir, 'dsh-auto-harness', 'reports.json')).list()
      assert.deepEqual(kept.map((item) => item.sessionId), ['recent'])
      const notes = new StatusBoard({ path: join(dir, 'dsh-auto-harness', 'status.json') })
      assert.deepEqual(
        notes.snapshot({ enabled: true, mode: 'observe', contextTokenInterval: 1 }).ticks.map((tick) => tick.sessionId),
        ['recent-note'],
      )
      assert.equal(statSync(join(dir, 'dsh-auto-harness', 'reports.json')).mode & 0o777, 0o600)
      const sessionDir = join(dir, 'sessions', 'harness-inspector-old')
      mkdirSync(sessionDir, { recursive: true })
      const sessionFile = join(sessionDir, 'session.jsonl')
      writeFileSync(sessionFile, '{"kept":true}\n')
      const removedAgain = runResultCleanup({
        reports: new ReportStore(join(dir, 'dsh-auto-harness', 'reports.json')),
        status: new StatusBoard({ path: join(dir, 'dsh-auto-harness', 'status.json') }),
        enabled: true,
        days: 7,
        nowMs: NOW,
      })
      assert.deepEqual(removedAgain, { removedReports: 0, removedNotes: 0 })
      assert.equal(existsSync(sessionFile), true)
      assert.equal(readFileSync(sessionFile, 'utf8'), '{"kept":true}\n')
      dispose?.()
      dispose?.()
      assert.equal(existsSync(sessionFile), true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('runs at startup and then on the interval until dispose', async () => {
    let runs = 0
    const stop = startResultCleanup({
      run: () => { runs += 1 },
      intervalMs: 25,
    })
    assert.equal(runs, 1)
    await new Promise((resolve) => { setTimeout(resolve, 70) })
    assert.equal(runs >= 2, true)
    const frozen = runs
    stop()
    await new Promise((resolve) => { setTimeout(resolve, 70) })
    assert.equal(runs, frozen)
    assert.equal(CLEANUP_INTERVAL_MS, 60 * 60 * 1000)
  })
})

function report(createdAt: string, sessionId: string): DetectionReport {
  return {
    reportNumber: '#001',
    sessionId,
    createdAt,
    statusLabel: '正常',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 0,
    qaPairs: [],
    findings: [],
    summary: 'summary',
    recommendation: 'continue',
    metrics: {
      branchCacheHitRate: null,
      inputTokens: 1,
      cacheReadTokens: 0,
      outputTokens: 1,
      extraTokens: 1,
      estimatedCostUsd: 0,
      latencyMs: 1,
    },
  }
}

function note(sessionId: string, recordedAt?: number): StatusNote {
  return {
    tick: {
      sessionId,
      snapshotId: `snap-${sessionId}`,
      action: 'observe',
      level: 'L0',
      ruleId: null,
      fire: false,
      kind: null,
      mutatedPrimary: false,
      suppressed: null,
      toolCalls: 0,
      reminder: null,
      injected: false,
      reactivate: false,
    },
    probe: null,
    semantic: null,
    rules: [],
    ...recordedAt === undefined ? {} : { recordedAt },
  }
}
