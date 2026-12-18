import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  metricsFrom,
  overCostCap,
  priceFromModelInfo,
  sessionCostStatuses,
} from '../src/reports/cost.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import {
  conversationPrefixBytes,
  latestPrefixBytes,
  snapshotFromStoredContext,
  storedContextTokens,
} from '../src/reports/storedContext.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

const branchUsage = {
  inputTokens: 100,
  outputTokens: 20,
  cacheReadTokens: 400,
  cacheWriteTokens: 0,
  totalTokens: null,
}

const inspectorUsage = {
  inputTokens: 50,
  outputTokens: 10,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  totalTokens: null,
}

const flashPrice = priceFromModelInfo(undefined, {
  provider: 'deepseek-account',
  model: 'deepseek-flash',
})

describe('conversation length denominators', () => {
  it('never uses JSON.stringify(events)/4 for stored length', () => {
    const events = [
      { type: 'turn/start', seq: 0 },
      { type: 'model/selection', seq: 1, data: { provider: 'deepseek-account', model: 'deepseek-flash' } },
      {
        type: 'assistant/message',
        seq: 2,
        data: {
          message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
          usage: { inputTokens: 200, outputTokens: 1, cacheReadTokens: 800, cacheWriteTokens: 0 },
        },
      },
      { type: 'turn/end', seq: 3 },
      // Padding that would inflate a naive JSON.stringify(events)/4 estimate.
      { type: 'tool/result', seq: 4, data: { output: 'x'.repeat(40_000) } },
    ]
    const jsonlTokens = Math.round(Buffer.byteLength(JSON.stringify(events), 'utf8') / 4)
    assert.equal(jsonlTokens > 5_000, true)
    assert.equal(storedContextTokens(events), 1_000)
    assert.equal(storedContextTokens(events, 8_000), 2_000)
    // Zero is not a one-token conversation — fall through to usage.
    assert.equal(storedContextTokens(events, 0), 1_000)
    assert.equal(latestPrefixBytes([{ sessionId: 's', prefixBytes: 4_000 }, { sessionId: 's', prefixBytes: 8_000 }], 's'), 8_000)
    assert.equal(latestPrefixBytes([{ sessionId: 's', prefixBytes: 0 }], 's'), undefined)
  })

  it('rebuilds stored snapshots with prompt material instead of an empty stub', () => {
    const events = [
      { type: 'turn/start', seq: 0 },
      { type: 'model/selection', seq: 1, data: { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'high' } },
      {
        type: 'request/header',
        seq: 2,
        data: {
          header: {
            config: { provider: 'deepseek-account', model: 'deepseek-flash' },
            tools: [{ name: 'bash', description: 'Run a shell command.', parameters: { type: 'object' } }],
          },
        },
      },
      {
        type: 'system/message',
        seq: 3,
        data: { message: { role: 'system', content: [{ type: 'text', text: 'You are a coding agent.' }] } },
      },
      {
        type: 'user/message',
        seq: 4,
        data: { role: 'user', content: [{ type: 'text', text: 'Fix the parser.' }] },
      },
      {
        type: 'assistant/message',
        seq: 5,
        data: {
          message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] },
          usage: { inputTokens: 90, outputTokens: 2, cacheReadTokens: 10, cacheWriteTokens: 0 },
        },
      },
      { type: 'turn/end', seq: 6 },
    ]
    const stored = snapshotFromStoredContext({
      sessionId: 'session-a',
      events,
      capturedAt: '2026-12-18T04:00:00.000Z',
    })
    assert.equal(stored.systemPrompt.includes('coding agent'), true)
    assert.equal(stored.messages.length >= 2, true)
    assert.equal(stored.tools.length, 1)
    assert.equal(stored.prefixBytes > 100, true)
    assert.equal(storedContextTokens(events), 100)
  })

  it('keeps metrics and contextTokens on one denominator for every trigger path', async () => {
    const cases: { trigger: string, contextTokens?: number, prefixBytes: number }[] = [
      { trigger: 'manual', prefixBytes: 40_000 },
      { trigger: 'manual', contextTokens: 10_000, prefixBytes: 72 },
      { trigger: '128K', prefixBytes: 512_000 },
      { trigger: 'compaction', prefixBytes: 80_000 },
    ]
    for (const row of cases) {
      let turn = 0
      const live = new LiveDetection(
        new ReportStore(),
        () => ({ ...DEFAULT_DETECTION, probeCount: 1 }),
        () => '2026-12-18T04:00:00.000Z',
        () => 1_000,
      )
      const listed = priceFromModelInfo({
        cost: { input: 0.14, output: 0.28, cacheRead: 0.014, cacheWrite: 0.14 },
      }, { provider: 'deepseek', model: 'deepseek-v4' })
      live.bind({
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
                    ? '{"probes":[{"question":"Q","ruleBasis":"Loaded"}]}'
                    : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}',
                }],
              }],
            },
          },
          async dispose() {},
        }),
        modelPrice: async () => listed,
        stream: async function* () {
          yield { type: 'text-delta', text: 'answer' }
          yield { type: 'usage', usage: branchUsage }
        },
        listModels: async () => [],
      })
      // createSnapshot sets prefixBytes; override for stub / size-node paths.
      const parent = Object.assign(snapshot(), { prefixBytes: row.prefixBytes })
      const report = row.contextTokens === undefined
        ? await live.run(parent, row.trigger)
        : await live.run(parent, row.trigger, row.contextTokens)
      const lengthBytes = conversationPrefixBytes(parent, row.contextTokens)
      const prefixTokens = Math.max(1, Math.round(lengthBytes / 4))
      const inputRate = listed.rates?.inputUsdPerToken ?? 1
      assert.equal(report.contextTokens, prefixTokens)
      assert.equal(report.metrics.extraTokens, 120)
      assert.equal(report.metrics.extraUncachedTokenRatio, 120 / prefixTokens)
      assert.equal(report.metrics.branchCacheHitRate, 400 / 500)
      assert.equal(typeof report.metrics.estimatedCostUsd, 'number')
      assert.equal(report.metrics.estimatedCostRatio, (report.metrics.estimatedCostUsd ?? 0) / (prefixTokens * inputRate))
      assert.equal((report.metrics.extraUncachedTokenRatio ?? 0) < 2, true)
      assert.equal((report.metrics.estimatedCostRatio ?? 0) < 2, true)
    }
  })

  it('prices cache, cost ratio, and the session cap ledger against the same length', () => {
    const prefixBytes = 40_000
    const prefixTokens = 10_000
    const priced = metricsFrom({
      branch: [branchUsage],
      inspector: [inspectorUsage],
      latencyMs: 12,
      prefixBytes,
      branchPrice: flashPrice,
      inspectorPrice: flashPrice,
    })
    const extraTokens = 100 + 20 + 50 + 10
    assert.equal(priced.extraTokens, extraTokens)
    assert.equal(priced.extraUncachedTokenRatio, extraTokens / prefixTokens)
    assert.equal(priced.branchCacheHitRate, 400 / 500)
    const inputRate = flashPrice.rates?.inputUsdPerToken ?? 0
    const usd = 100 * inputRate
      + 400 * (flashPrice.rates?.cacheReadUsdPerToken ?? 0)
      + 20 * (flashPrice.rates?.outputUsdPerToken ?? 0)
      + 50 * inputRate
      + 10 * (flashPrice.rates?.outputUsdPerToken ?? 0)
    assert.equal(priced.estimatedCostUsd, usd)
    assert.equal(priced.estimatedCostRatio, usd / (prefixTokens * inputRate))

    const rows = sessionCostStatuses({
      cap: 0.05,
      reports: [{
        sessionId: 'session-a',
        contextTokens: prefixTokens,
        metrics: {
          extraTokens,
          branchCacheHitRate: priced.branchCacheHitRate,
          estimatedCostUsd: priced.estimatedCostUsd,
          pricingSource: 'published-fallback',
          pricingInputUsdPerToken: inputRate,
        },
      }],
      ticks: [{ sessionId: 'session-a', prefixBytes }],
      spentBySession: { 'session-a': 2_000 },
    })
    assert.equal(rows[0]?.prefixBytes, prefixBytes)
    assert.equal(rows[0]?.spentExtraTokens, 2_000)
    assert.equal(rows[0]?.extraUncachedTokenRatio, 2_000 / prefixTokens)
    assert.equal(rows[0]?.extraCostRatio, 2_000 / prefixTokens)
    assert.equal(rows[0]?.costCapReached, overCostCap(2_000, prefixBytes, 0.05))
    assert.equal(rows[0]?.costCapReached, true)
    assert.equal(rows[0]?.estimatedExtraCostUsd, priced.estimatedCostUsd)
    assert.equal(rows[0]?.estimatedExtraCostRatio, (priced.estimatedCostUsd ?? 0) / (prefixTokens * inputRate))
    assert.equal(rows[0]?.cacheHitRate, 400 / 500)
  })

  it('prefers the live tick length over a stale report contextTokens fallback', () => {
    const rows = sessionCostStatuses({
      cap: 0.05,
      reports: [{
        sessionId: 'session-a',
        contextTokens: 724_286,
        metrics: { extraTokens: 1_855, estimatedCostUsd: 0.0004, pricingSource: 'published-fallback', pricingInputUsdPerToken: 0.14 / 1_000_000 },
      }],
      ticks: [{ sessionId: 'session-a', prefixBytes: 46_665 }],
      spentBySession: { 'session-a': 1_855 },
    })
    assert.equal(rows[0]?.prefixBytes, 46_665)
    assert.equal(rows[0]?.extraUncachedTokenRatio, 1_855 / Math.round(46_665 / 4))
    assert.equal((rows[0]?.extraUncachedTokenRatio ?? 99) < 1, true)
  })
})
