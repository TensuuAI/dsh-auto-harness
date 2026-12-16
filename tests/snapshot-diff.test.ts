import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { diffSnapshots } from '../src/fidelity/diff.ts'
import { verifyPrefixFidelity } from '../src/fidelity/verify.ts'
import { createSnapshot } from '../src/snapshot/prefixHash.ts'
import { projectForkSnapshot } from '../src/probeRunner/forkProjection.ts'
import { snapshot } from './helpers.ts'

describe('snapshot diff and prefix fidelity', () => {
  it('reports no prefix mismatches for an exact replay', () => {
    const parent = snapshot()
    const replay = createSnapshot({
      ...parent,
      snapshotId: 'snap-replay',
      source: 'replay',
      sessionId: 'session-replay',
      parentSessionId: parent.sessionId,
    })
    const report = verifyPrefixFidelity(parent, replay)
    assert.equal(report.ok, true)
    assert.equal(report.prefixHashEqual, true)
    assert.equal(report.extendsPrefix, true)
    assert.deepEqual(report.mismatches, [])
    const raw = diffSnapshots(parent, replay).map((item) => item.path)
    assert.ok(raw.includes('source'))
    assert.ok(raw.includes('sessionId'))
  })

  it('accepts a fork that appends the relay task after the completed prefix', () => {
    const parent = snapshot()
    const child = projectForkSnapshot(parent, {
      task: 'Review the parser diff.',
      snapshotId: 'snap-fork',
      sessionId: 'session-fork',
      capturedAt: '2026-12-16T08:00:00.000Z',
      inFlightMessageCount: 1,
    })
    const report = verifyPrefixFidelity(parent, child, { parentMessageCount: 1 })
    assert.equal(report.ok, true)
    assert.equal(report.extendsPrefix, true)
    assert.equal(report.prefixHashEqual, false)
    assert.equal(report.appendedMessageCount, 1)
    assert.match(child.messages.at(-1)?.content ?? '', /^Agent lead sent a message: \nReview the parser diff\./)
    const full = verifyPrefixFidelity(parent, child)
    assert.equal(full.ok, false)
    assert.equal(full.extendsPrefix, false)
  })

  it('rejects a tool schema change even when messages match', () => {
    const parent = snapshot()
    const child = createSnapshot({
      ...parent,
      snapshotId: 'snap-tools',
      source: 'fork-child',
      sessionId: 'session-fork',
      parentSessionId: parent.sessionId,
      tools: [
        ...parent.tools,
        { name: 'structured_output', description: 'Finish.', parameters: { type: 'object' } },
      ],
    })
    const report = verifyPrefixFidelity(parent, child)
    assert.equal(report.ok, false)
    assert.equal(report.toolsMatch, false)
    assert.equal(report.sharedPrefixHash === report.parentPrefixHash, false)
    assert.ok(report.mismatches.some((item) => item.path === 'tools'))
  })

  it('rejects a recompaction that rewrites the shared prefix', () => {
    const parent = snapshot()
    const child = createSnapshot({
      ...parent,
      snapshotId: 'snap-compact',
      source: 'fork-child',
      sessionId: 'session-fork',
      messages: [{ role: 'user', content: 'Summary of the earlier parser work.' }],
      compaction: {
        summaryCount: parent.compaction.summaryCount + 1,
        surfaceReplaceGeneration: 3,
        activeCompactionId: 'cmp-2',
      },
    })
    const report = verifyPrefixFidelity(parent, child)
    assert.equal(report.ok, false)
    assert.equal(report.compactionMatch, false)
    assert.equal(report.extendsPrefix, false)
  })

  it('fails closed when a stored prefix hash was replaced', () => {
    const parent = snapshot()
    const child = snapshot({ snapshotId: 'other' })
    const tampered = { ...child, prefixHash: '0'.repeat(64) }
    const report = verifyPrefixFidelity(parent, tampered)
    assert.equal(report.storedHashesMatch, false)
    assert.equal(report.ok, false)
  })
})
