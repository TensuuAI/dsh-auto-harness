import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { budgetStatus, priceFromModelInfo, sessionCostStatuses, usageRatios } from '../src/reports/cost.ts'
import { storedContextTokens } from '../src/reports/storedContext.ts'
import { SessionUsage } from '../src/usage/sessionUsage.ts'

function message(seq: number, inputTokens: number, cacheReadTokens: number, outputTokens: number, cacheWriteTokens = 0) {
  return {
    seq, type: 'assistant/message', data: {
      message: { source: { provider: 'deepseek', model: 'deepseek-flash' } },
      usage: { inputTokens, cacheReadTokens, outputTokens, cacheWriteTokens },
    },
  }
}

describe('session cost ledger', () => {
  it('uses the 47M session totals independently of retained checks, prefix size and compaction', async () => {
    const history = [message(1, 1_194_145, 46_041_223, 80_595)]
    const session = { id: 'primary', snapshotEvents: () => history }
    const usage = new SessionUsage()
    await Promise.all([usage.sync(session), usage.sync(session)])
    for (const prefixBytes of [1_024_000, 400_936, 400, 0]) {
      const row = sessionCostStatuses({
        cap: 0.05, reports: [], spentBySession: { primary: 52_932 }, primaryBySession: usage.all(),
        ticks: [{ sessionId: 'primary', prefixBytes }],
      })[0]!
      assert.equal(row.primaryTotalTokens, 47_315_963)
      assert.equal(row.primaryUncachedTokens, 1_274_740)
      assert.equal(row.extraUncachedTokenRatio, 52_932 / 1_274_740)
      assert.equal(row.budgetState, 'available')
      assert.equal(row.estimatedExtraCostRatio, null)
      assert.equal(row.extraTotalTokenRatio, null)
    }
  })

  it('reconciles streaming usage with committed events once and excludes inherited events', async () => {
    const history = [message(1, 5000, 50, 50), message(2, 80, 400, 10, 10)]
    const session = { id: 'fork', inheritedEventCount: 2, snapshotEvents: () => history }
    const ledger = new SessionUsage()
    ledger.price = async (provider, model) => priceFromModelInfo(undefined, { provider, model })
    await ledger.sync(session)
    const detection = { extraTokens: 5, totalTokens: 55, complete: true, estimatedCostUsd: 0.00001 }
    assert.equal(budgetStatus(ledger.get('fork'), detection, 0.05).state, 'reached')
    const next = message(3, 90, 200, 10)
    await ledger.project('fork', { ...next.data.usage, totalTokens: 300 }, next.data.message.source)
    assert.equal(ledger.get('fork')?.totalTokens, 800)
    history.push(next)
    await ledger.sync(session)
    await ledger.sync(session)
    const row = ledger.get('fork')!
    assert.equal(row.totalTokens, 800)
    assert.equal(row.uncachedTokens, 200)
    assert.equal(budgetStatus(row, detection, 0.05).state, 'available')
    assert.equal(usageRatios(row, detection).extraTotalTokenRatio, 55 / 800)
    assert.ok(row.estimatedCostUsd && row.estimatedCostUsd > 0)
    assert.equal(usageRatios(row, detection).estimatedExtraCostRatio, 0.00001 / row.estimatedCostUsd)
  })

  it('blocks on missing usage but keeps disabled limits open', async () => {
    const ledger = new SessionUsage()
    await ledger.sync({ id: 's', snapshotEvents: () => [{ seq: 0, type: 'assistant/message' }, message(1, 10, 20, 30)] })
    const detection = { extraTokens: 1, totalTokens: 1, complete: true, estimatedCostUsd: null }
    assert.equal(budgetStatus(ledger.get('s'), detection, 0.05).state, 'unknown')
    assert.equal(budgetStatus(ledger.get('s'), detection, 0).state, 'disabled')
  })

  it('never falls back to the pre-compaction prompt or a stale tick', () => {
    const events = [message(1, 90_000, 100_000, 150), { type: 'compaction/summary', seq: 2 }]
    assert.ok(storedContextTokens(events, 760_000) < 190_000)
    assert.equal(storedContextTokens([...events, message(3, 1, 40_000, 400, 8)], 760_000), 40_009)
  })
})
