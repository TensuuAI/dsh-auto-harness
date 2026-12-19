import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { overCostCap, sessionCostStatuses } from '../src/reports/cost.ts'

describe('session extra-cost cap status', () => {
  it('marks a session when extra tokens reach the cap and keeps the ratio', () => {
    const under = sessionCostStatuses({
      primaryBySession: new Map([['session-a', { uncachedTokens: 1_000, totalTokens: 50_000, complete: true, estimatedCostUsd: null }]]),
      cap: 0.05,
      reports: [{ sessionId: 'session-a', metrics: { extraTokens: 10 } }],
      ticks: [{ sessionId: 'session-a', prefixBytes: 4_000 }],
    })
    assert.equal(under.length, 1)
    assert.equal(under[0]?.costCapReached, false)
    assert.equal(under[0]?.extraCostRatio, 10 / 1_000)
    assert.equal(under[0]?.extraCostCap, 0.05)
    assert.equal(under[0]?.spentExtraTokens, 10)
    assert.equal(under[0]?.prefixBytes, 4_000)

    const reached = sessionCostStatuses({
      primaryBySession: new Map([['session-a', { uncachedTokens: 2_000, totalTokens: 50_000, complete: true, estimatedCostUsd: null }]]),
      cap: 0.05,
      reports: [
        { sessionId: 'session-a', metrics: { extraTokens: 40 }, contextTokens: 10 },
        { sessionId: 'session-a', metrics: { extraTokens: 60 } },
      ],
      ticks: [
        { sessionId: 'session-a', prefixBytes: 1_000 },
        { sessionId: 'session-a', prefixBytes: 8_000 },
      ],
    })
    assert.equal(reached[0]?.spentExtraTokens, 100)
    assert.equal(reached[0]?.prefixBytes, 8_000)
    assert.equal(reached[0]?.extraCostRatio, 100 / 2_000)
    assert.equal(reached[0]?.costCapReached, true)
    assert.equal(overCostCap(100, 2_000, 0.05), true)

    const exact = sessionCostStatuses({
      primaryBySession: new Map([['session-b', { uncachedTokens: 1_000, totalTokens: 50_000, complete: true, estimatedCostUsd: null }]]),
      cap: 0.05,
      reports: [{ sessionId: 'session-b', metrics: { extraTokens: 50 } }],
      ticks: [{ sessionId: 'session-b', prefixBytes: 4_000 }],
    })
    assert.equal(exact[0]?.extraCostRatio, 0.05)
    assert.equal(exact[0]?.costCapReached, true)
  })

  it('leaves the flag clear when the cap is off, the prefix is unknown, or the session is under the cap', () => {
    const open = sessionCostStatuses({
      cap: 0,
      reports: [{ sessionId: 'session-a', metrics: { extraTokens: 1_000_000 } }],
      ticks: [{ sessionId: 'session-a', prefixBytes: 400 }],
    })
    assert.equal(open[0]?.extraCostCap, 0)
    assert.equal(open[0]?.costCapReached, false)

    const unknown = sessionCostStatuses({
      cap: 0.05,
      reports: [{ sessionId: 'session-a', metrics: { extraTokens: 100 } }],
      ticks: [{ sessionId: 'session-a' }],
    })
    assert.equal(unknown[0]?.prefixBytes, null)
    assert.equal(unknown[0]?.extraCostRatio, null)
    assert.equal(unknown[0]?.costCapReached, false)

    const fromReport = sessionCostStatuses({
      cap: 0.05,
      reports: [{ sessionId: 'session-a', metrics: { extraTokens: 100 }, contextTokens: 500 }],
      ticks: [],
    })
    assert.equal(fromReport[0]?.prefixBytes, 2_000)
    assert.equal(fromReport[0]?.costCapReached, false)
    assert.equal(fromReport[0]?.budgetState, 'unknown')

    const rows = sessionCostStatuses({
      cap: undefined,
      reports: [{ sessionId: 'session-b', metrics: { extraTokens: 1 } }],
      ticks: [{ sessionId: 'session-a', prefixBytes: 100 }],
    })
    assert.deepEqual(rows.map((row) => row.sessionId), ['session-a', 'session-b'])
    assert.equal(rows[0]?.extraCostCap, 0.05)
    assert.equal(rows[0]?.costCapReached, false)
  })

  it('puts the cap rows on the status document the panel reads', () => {
    const plugin = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')
    assert.equal(plugin.includes('sessions: sessionCostStatuses('), true)
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes('costCapNotice(t, status, sessionId, reports.length)'), true)
    assert.equal(client.includes('costCapNotice(t, session.status, sessionId,'), true)
    assert.equal(client.includes('data-harness-session-total'), true)
    assert.equal(client.includes("'data-harness-cost-cap':"), true)
    assert.equal(client.includes("reached ? 'reached' : 'clear'"), true)
    assert.equal(client.includes('data-harness-dock-card'), true)
    assert.equal((client.match(/h\(SessionHarnessPanel/g) ?? []).length, 2)
  })
})
