import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { runInNewContext } from 'node:vm'

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const functions = ['labelOf', 'percent', 'money', 'estimateLabel', 'fillTemplate', 'usageText', 'sessionUsageView', 'sessionCostRow', 'contextTokenText']
const source = functions.map(name => {
  const start = client.indexOf(`    function ${name}(`)
  assert.ok(start > 0, name)
  return client.slice(start, client.indexOf('\n    }', start) + 6)
}).join('\n')

function view(language: 'zh' | 'en', row: Record<string, unknown>) {
  const { strings } = JSON.parse(readFileSync(new URL(`../locale/${language}.json`, import.meta.url), 'utf8'))
  return runInNewContext(`${source}
    const translate = key => strings[key] ?? key
    const status = { sessions: [row], ticks: [{ sessionId: row.sessionId, prefixBytes: 400936 }] }
    ;({ ...sessionUsageView(translate, row, 3), context: contextTokenText(translate, status, row.sessionId) })`,
  { strings, row }) as { line: string, cycle: string, reason: string, details: string[], context: string }
}

describe('session usage in the panel and dock', () => {
  it('shows cumulative checks separately from retained reports and uses the current cycle context', () => {
    const result = view('zh', {
      sessionId: 's', counts: { size: 1, compaction: 3, manual: 0 },
      primaryTotalTokens: 47_315_963, primaryUncachedTokens: 1_274_740, spentExtraTokens: 52_932,
      detectionTotalTokens: null, extraUncachedTokenRatio: 52_932 / 1_274_740, extraCostCap: 0.05,
      automatic: { cycle: 3, reason: 'below-threshold', nextNode: '128K', contextTokens: 117854, contextWindow: 256000 },
    })
    assert.match(result.line, /4 次.*4\.15%.*5\.00%/)
    assert.match(result.cycle, /第 4 个周期.*128K/)
    assert.match(result.reason, /尚未达到/)
    assert.equal(result.context, '117,854 / 256,000')
    const details = result.details.join('\n')
    assert.match(details, /保留报告 3 份/)
    assert.match(details, /47,315,963.*1,274,740/)
    assert.match(details, /52,932/)
    assert.match(details, /历史用量不完整/)
    assert.match(details, /价格未知/)
  })

  it('separates cost and total token shares and handles unavailable usage without inventing zero', () => {
    const result = view('en', {
      primaryTotalTokens: 1000, detectionTotalTokens: 120, extraTotalTokenRatio: 0.12,
      estimatedExtraCostUsd: 0.05, estimatedExtraCostRatio: 0.02, pricingSource: 'model-info',
      extraCostCap: 0, automatic: { cycle: 0, reason: 'context-unavailable' },
    })
    assert.match(result.line, /Disabled/)
    assert.doesNotMatch(result.line, /0\.00%/)
    assert.match(result.reason, /Context unavailable/)
    assert.notEqual(result.context, '100234')
    assert.match(result.details.join('\n'), /Total token share: 12\.00%\nEstimated cumulative check cost: \$0\.0500 · 2\.00%/)
    assert.match(view('en', { budgetState: 'unknown' }).reason, /Usage unavailable/)
  })
})
