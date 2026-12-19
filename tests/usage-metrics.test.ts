import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import {
  isPublishedFlashRoute,
  metricsFrom,
  priceFromModelInfo,
  sessionCostStatuses,
} from '../src/reports/cost.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

const usage = {
  inputTokens: 1_000_000,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  totalTokens: null,
}

describe('separate usage, cache, and estimated cost', () => {
  it('keeps the token cap, prices from model info, and does not borrow the Flash list', () => {
    assert.equal(isPublishedFlashRoute('deepseek-account', 'deepseek-flash'), true)
    assert.equal(isPublishedFlashRoute('acme', 'deepseek-flash'), false)
    assert.equal(isPublishedFlashRoute('deepseek', 'deepseek-v4'), false)

    const listed = priceFromModelInfo({
      cost: { input: 2, output: 8, cacheRead: 0.2, cacheWrite: 2 },
    }, { provider: 'acme', model: 'custom' })
    assert.equal(listed.source, 'model-info')
    assert.equal(listed.rates?.inputUsdPerToken, 2 / 1_000_000)

    const flash = priceFromModelInfo({ context: { contextWindow: 1_000_000 } }, {
      provider: 'deepseek-official',
      model: 'deepseek-flash',
    })
    assert.equal(flash.source, 'published-fallback')
    const custom = priceFromModelInfo({ context: { contextWindow: 1_000_000 } }, {
      provider: 'acme',
      model: 'custom',
    })
    assert.equal(custom.source, 'unknown')
    assert.equal(custom.rates, undefined)
    assert.equal(priceFromModelInfo({ cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }, {
      provider: 'acme',
      model: 'custom',
    }).source, 'unknown')

    const unknown = metricsFrom({
      branch: [usage],
      inspector: [],
      latencyMs: 1,
      prefixBytes: 4_000_000,
      branchPrice: custom,
    })
    assert.equal(unknown.extraTokens, 1_000_000)
    assert.equal(unknown.extraUncachedTokenRatio, null)
    assert.equal(unknown.branchCacheHitRate, 0)
    assert.equal(unknown.estimatedCostUsd, null)
    assert.equal(unknown.estimatedCostRatio, null)
    assert.equal(unknown.pricingSource, 'unknown')

    const priced = metricsFrom({
      branch: [{ inputTokens: 0, outputTokens: 0, cacheReadTokens: 1_000_000, cacheWriteTokens: 0, totalTokens: null }],
      inspector: [],
      latencyMs: 1,
      prefixBytes: 4_000_000,
      branchPrice: listed,
    })
    assert.equal(priced.extraTokens, 0)
    assert.equal(priced.extraUncachedTokenRatio, null)
    assert.equal(priced.branchCacheHitRate, 1)
    assert.equal(priced.estimatedCostUsd, 0.2)
    assert.equal(priced.pricingSource, 'model-info')
    assert.equal(priced.estimatedCostRatio, null)

    const fallback = metricsFrom({
      branch: [usage],
      inspector: [],
      latencyMs: 1,
      prefixBytes: 4_000_000,
      branchPrice: flash,
    })
    assert.equal(fallback.pricingSource, 'published-fallback')
    assert.equal(fallback.estimatedCostUsd, 0.14)
    assert.notEqual(fallback.estimatedCostUsd, unknown.estimatedCostUsd)
  })

  it('puts the three figures on a session row without changing the cap', () => {
    const rows = sessionCostStatuses({
      primaryBySession: new Map([['session-a', { uncachedTokens: 2_000, totalTokens: 20_000, complete: true, estimatedCostUsd: null }]]),
      cap: 0.05,
      reports: [{
        sessionId: 'session-a',
        metrics: {
          extraTokens: 100,
          branchCacheHitRate: 0.25,
          estimatedCostUsd: null,
          pricingSource: 'unknown',
        },
      }],
      ticks: [{ sessionId: 'session-a', prefixBytes: 8_000 }],
    })
    assert.equal(rows[0]?.costCapReached, true)
    assert.equal(rows[0]?.extraCostRatio, 100 / 2_000)
    assert.equal(rows[0]?.extraUncachedTokenRatio, rows[0]?.extraCostRatio)
    assert.equal(rows[0]?.cacheHitRate, 0.25)
    assert.equal(rows[0]?.estimatedExtraCostUsd, null)
    assert.equal(rows[0]?.estimatedExtraCostRatio, null)
    assert.equal(rows[0]?.pricingSource, 'unknown')

    const priced = sessionCostStatuses({
      primaryBySession: new Map([['session-b', { uncachedTokens: 1_000, totalTokens: 10_000, complete: true, estimatedCostUsd: 0.5 }]]),
      cap: 0.05,
      reports: [
        {
          sessionId: 'session-b',
          metrics: {
            extraTokens: 10,
            branchCacheHitRate: 0.5,
            estimatedCostUsd: 0.01,
            pricingSource: 'model-info',
            pricingInputUsdPerToken: 0.000002,
          },
        },
        {
          sessionId: 'session-b',
          metrics: {
            extraTokens: 5,
            branchCacheHitRate: 0.8,
            estimatedCostUsd: 0.02,
            pricingSource: 'model-info',
            pricingInputUsdPerToken: 0.000002,
          },
        },
      ],
      ticks: [{ sessionId: 'session-b', prefixBytes: 4_000 }],
    })
    assert.equal(priced[0]?.cacheHitRate, 0.8)
    assert.equal(priced[0]?.estimatedExtraCostUsd, 0.03)
    assert.equal(priced[0]?.estimatedExtraCostRatio, 0.03 / 0.5)
    assert.equal(priced[0]?.costCapReached, false)
  })

  it('records a model-info estimate on a live check and shows the three labels', async () => {
    let turn = 0
    const live = new LiveDetection(new ReportStore(), () => ({ ...DEFAULT_DETECTION, probeCount: 1 }), () => '2026-12-17T13:00:00.000Z', () => 1_000)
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
      modelPrice: async (provider, model) => priceFromModelInfo({
        cost: { input: 3, output: 9, cacheRead: 0.3, cacheWrite: 3 },
      }, { provider, model }),
      stream: async function* () {
        yield { type: 'text-delta', text: 'answer' }
        yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 30, cacheWriteTokens: 0 } }
      },
      listModels: async () => [],
    })
    const report = await live.run(snapshot(), 'manual')
    assert.equal(report.metrics.pricingSource, 'model-info')
    assert.equal(report.metrics.branchCacheHitRate, 30 / 40)
    assert.equal(report.metrics.extraTokens, 12)
    assert.equal(report.metrics.extraUncachedTokenRatio, null)
    assert.equal(typeof report.metrics.estimatedCostUsd, 'number')
    assert.equal((report.metrics.estimatedCostUsd ?? 0) > 0, true)
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes("data-harness-usage-metrics': 'panel'"), true)
    assert.equal(client.includes("data-harness-usage-metrics': 'dock'"), true)
    assert.equal(client.includes("t('kpiUncached')"), true)
    assert.equal(client.includes("t('pricingUnknown')"), true)
    assert.equal(client.includes('selectModel'), false)
  })
})
