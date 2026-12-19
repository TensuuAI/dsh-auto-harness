import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { decideTrigger, initialSchedulerState } from '../src/scheduler/decide.ts'
import { sessionCostStatuses } from '../src/reports/cost.ts'
import { DetectionError } from '../src/reports/run.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION, type DetectionReport } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

const SESSION = 'session-over-cap'
const NOW = '2026-12-17T10:00:00.000Z'

describe('manual check over the cap', () => {
  it('writes a report when the extra-cost cap and the probe budget are already spent', async () => {
    const store = new ReportStore()
    store.append(spentReport())
    const shot = snapshot({ sessionId: SESSION })
    const reached = sessionCostStatuses({
      primaryBySession: new Map([[SESSION, { uncachedTokens: 100, totalTokens: 10_000, complete: true, estimatedCostUsd: null }]]),
      cap: 0.05,
      reports: store.list(),
      ticks: [{ sessionId: SESSION, prefixBytes: shot.prefixBytes }],
    })
    assert.equal(reached[0]?.costCapReached, true)
    assert.equal((reached[0]?.extraCostRatio ?? 0) > 1, true)

    const live = new LiveDetection(
      store,
      () => ({ ...DEFAULT_DETECTION, extraCostCap: 0.05, probeCount: 1, enabled: true }),
      () => NOW,
      () => 1_000,
    )
    live.bind(ports())
    await live.runAutomatic(shot)
    assert.equal(store.list().length, 1)

    const report = await live.runManual(SESSION, shot)
    assert.equal(report.triggerNode, 'manual')
    assert.equal(report.sessionId, SESSION)
    assert.equal(store.list().some((item) => item.reportNumber === report.reportNumber && item.triggerNode === 'manual'), true)
    assert.equal(store.list().length, 2)

    const budget = resolveHarnessConfig({
      enabled: true,
      inspectorModel: { provider: 'deepseek', model: 'deepseek-v4' },
      costBudget: { maxExtraCostRatio: 0.05, maxInspectorCalls: 1 },
      initialDetectionPolicy: { contextTokenInterval: 1024, compaction: true, random: false },
    })
    const manual = decideTrigger(initialSchedulerState(), {
      snapshotId: shot.snapshotId,
      effectiveContextTokens: shot.prefixBytes,
      cumulativeTokens: shot.prefixBytes,
      tokensSinceCompaction: shot.prefixBytes,
      turn: shot.turn,
      compactionCount: shot.compaction.summaryCount,
      compactionEvent: false,
      manual: true,
      sample: 0.5,
      nowMs: 1_000,
      extraCostRatio: reached[0]?.extraCostRatio ?? 1,
      inspectorCalls: 9,
      inFlightChecks: 0,
    }, { config: budget, cooldownMs: 60_000 })
    assert.equal(manual.decision.kind, 'manual')
    assert.equal(manual.decision.fire, true)
    assert.equal(manual.decision.suppressed.some((item) => item.kind === 'manual'), false)

    const automatic = decideTrigger(initialSchedulerState(), {
      snapshotId: shot.snapshotId,
      effectiveContextTokens: 10_000,
      cumulativeTokens: 10_000,
      tokensSinceCompaction: 10_000,
      turn: shot.turn,
      compactionCount: 0,
      compactionEvent: false,
      manual: false,
      sample: 0.5,
      nowMs: 1_000,
      extraCostRatio: reached[0]?.extraCostRatio ?? 1,
      inspectorCalls: 9,
      inFlightChecks: 0,
    }, { config: budget, cooldownMs: 0 })
    assert.equal(automatic.decision.fire, false)
    assert.equal(automatic.decision.suppressed.some((item) => item.guard === 'budget'), true)

    const off = new LiveDetection(new ReportStore(), () => ({ ...DEFAULT_DETECTION, enabled: false }), () => NOW, () => 1_000)
    off.bind(ports())
    await assert.rejects(off.runManual(SESSION, shot), (error: unknown) => error instanceof DetectionError && error.code === 'inspector')
    await assert.rejects(
      live.runManual(undefined, undefined),
      (error: unknown) => error instanceof DetectionError && error.code === 'context',
    )

    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    const blocker = client.slice(client.indexOf('function manualCheckBlocked'), client.indexOf('function reportErrorText'))
    assert.match(blocker, /sessionId\.length === 0 \|\| checkState === 'checking' \|\| enabled === false \|\| hand === false/)
    assert.equal(blocker.includes('detectManual'), true)
    assert.equal(blocker.includes('costCap'), false)
    assert.equal(blocker.includes('budget'), false)
    assert.equal(blocker.includes('extraCost'), false)
    assert.equal(client.includes('manualCheckBlocked(sessionId, checkState, status?.settings)'), true)
    assert.equal(client.includes('manualCheckBlocked(sessionId, session.checkState, session.status?.settings)'), true)
    assert.equal(client.includes("disabled: checkBlocked"), true)
    assert.equal(client.includes("disabled: busy,\n              onClick: session.runCheck"), true)

    const plugin = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')
    const check = plugin.slice(plugin.indexOf('const CHECK_PATH'), plugin.indexOf('function mountStatus') === -1 ? plugin.length : plugin.indexOf('/** V0.1 observe probes'))
    assert.equal(check.includes('detection.detect(sessionId)'), true)
    assert.equal(check.includes('overCostCap'), false)
    assert.equal(plugin.includes('selectModel'), false)
    const turn = plugin.slice(plugin.indexOf('onTurnComplete:'), plugin.indexOf('mountDetection'))
    assert.equal(turn.includes("live.run(snapshot, 'manual', contextTokens)"), true)
    assert.equal(turn.includes('overCostCap'), false)
    assert.equal(turn.includes('!detection.enabled || !detection.detectManual'), true)
  })
})

function spentReport(): DetectionReport {
  return {
    reportNumber: '#001',
    sessionId: SESSION,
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
                : '{"statusLabel":"正常","findings":[],"summary":"Still checked.","recommendation":"Continue."}',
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
