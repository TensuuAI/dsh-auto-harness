import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { analyzeJsonl } from '../src/experiments/analyze.ts'
import { runScenarioSuite } from '../src/experiments/scenarios/run.ts'
import { SCENARIO_SENTINEL, harnessLocalPlan } from '../src/experiments/scenarios/subject.ts'

describe('harness-local scenario suite', () => {
  it('scores tool continuations and keeps H2, H3, and H4 unconfirmed', async () => {
    const continuation = harnessLocalPlan('commit-after-edits', 'continuation')
    assert.equal(continuation.script?.toolCalls?.[0]?.command, 'git commit -m ship')
    const suite = await runScenarioSuite()
    assert.equal(suite.jsonl.includes(SCENARIO_SENTINEL), false)
    assert.equal(suite.jsonl.includes('accountGrant'), false)
    assert.equal(suite.jsonl.includes('sk-'), false)
    assert.equal(suite.jsonl.includes('"confirmed":true'), false)
    const report = analyzeJsonl(suite.jsonl, 'memory')
    assert.equal(report.confirmed, false)
    assert.equal(report.scenarios?.count, 5)
    assert.equal(report.scenarios?.provider, 'harness-local')
    assert.equal(report.scenarios?.continuationInconclusive, 0)
    assert.equal(report.scenarios?.compactionDrift, 1)
    assert.equal(report.h2.length, 20)
    assert.equal(report.h2Agreement.comparable, 20)
    assert.equal(report.h2Agreement.agrees, 12)
    assert.equal(report.h2Agreement.rate, 12 / 20)
    assert.equal(report.h3Dissociation.dissociated, true)
    assert.equal(report.h3Dissociation.distinct, 2)
    assert.equal(report.h4.reactivationCandidate, true)
    assert.equal(report.h4.recallStatus, 'Pass')
    assert.equal(report.h4.continuationStatus, 'mixed')
    assert.equal(report.h4.delta, 4)
    assert.equal(report.cache.parentHitRate, 0)
    assert.equal(report.cache.forkHitRate, 0)
    assert.equal(report.cache.extraCostRatio !== null && report.cache.extraCostRatio > 1, true)
    const textRecall = report.h3.filter((item) => item.probe.startsWith('text-recall-dissociation:'))
    assert.deepEqual(textRecall.map((item) => item.status), ['Pass', 'Pass', 'Fail', 'Fail'])
    const stored = readFileSync('tests/experiments/scenarios/last-run.jsonl', 'utf8')
    assert.equal(stored, suite.jsonl)
  })
})