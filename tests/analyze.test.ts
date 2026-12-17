import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { analyzeFiles } from '../src/experiments/analyze.ts'

describe('experiment analyzer', () => {
  it('reports H2, H3, H4, and the recorded cache ratio without confirming them', () => {
    const report = analyzeFiles([
      { path: 'tests/experiments/live/last-run.jsonl', text: readFileSync('tests/experiments/live/last-run.jsonl', 'utf8') },
      { path: 'tests/cache-bench/last-run.jsonl', text: readFileSync('tests/cache-bench/last-run.jsonl', 'utf8') },
    ])
    assert.equal(report.confirmed, false)
    const live = report.files[0]
    assert.ok(live)
    assert.equal(live.h2.length, 4)
    assert.equal(live.h2.every((pair) => pair.agrees === null), true)
    assert.deepEqual(live.h3.map((item) => item.status), ['Pass', 'Pass', 'Pass', 'Pass'])
    assert.equal(live.h4.reactivationCandidate, false)
    assert.equal(live.h4.continuationStatus, 'Inconclusive')
    assert.equal(live.h4.delta, null)
    assert.equal(live.h2Agreement.comparable, 0)
    assert.equal(live.h2Agreement.rate, null)
    assert.equal(live.h3Dissociation.dissociated, false)
    assert.equal(live.scenarios, null)
    const cache = report.files[1]
    assert.ok(cache)
    assert.equal(cache.cache.parentHitRate, 0)
    assert.equal(cache.cache.forkHitRate, 1920 / 2143)
    assert.equal(cache.cache.extraCostRatio, 2145 / 1993)
    assert.equal(cache.confirmed, false)
    assert.equal(JSON.stringify(report).includes('accountGrant'), false)
  })
})
