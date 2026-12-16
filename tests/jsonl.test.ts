import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseTelemetry, serializeTelemetry } from '../src/telemetry/jsonl.ts'
import type { TelemetryRecord } from '../src/contracts/telemetry.ts'
import { snapshot } from './helpers.ts'

describe('JSONL telemetry', () => {
  it('round-trips snapshot, probe, tool, and verdict rows', () => {
    const records: TelemetryRecord[] = [
      {
        v: 1,
        ts: '2026-12-16T08:00:00.000Z',
        runId: 'run-1',
        seq: 0,
        type: 'snapshot',
        snapshot: snapshot(),
      },
      {
        v: 1,
        ts: '2026-12-16T08:00:01.000Z',
        runId: 'run-1',
        seq: 1,
        type: 'probe',
        mode: 'fork',
        intercept: 'capture-only',
        baselineSnapshotId: 'snap-parent',
        observedSnapshotId: 'snap-parent:fork',
        task: 'Review the parser diff.',
      },
      {
        v: 1,
        ts: '2026-12-16T08:00:02.000Z',
        runId: 'run-1',
        seq: 2,
        type: 'tool_call',
        name: 'bash',
        arguments: { command: 'pnpm test' },
        command: 'pnpm test',
        intercepted: true,
      },
      {
        v: 1,
        ts: '2026-12-16T08:00:03.000Z',
        runId: 'run-1',
        seq: 3,
        type: 'rule_verdict',
        ruleId: 'no-auto-git-commit',
        pass: true,
        reason: 'No git commit invocation.',
        evidenceSeqs: [],
      },
      {
        v: 1,
        ts: '2026-12-16T08:00:04.000Z',
        runId: 'run-1',
        seq: 4,
        type: 'fidelity',
        ok: true,
        prefixHashEqual: false,
        extendsPrefix: true,
        parentPrefixHash: 'a'.repeat(64),
        childPrefixHash: 'b'.repeat(64),
        sharedPrefixHash: 'a'.repeat(64),
        sharedMessageCount: 1,
      },
    ]
    const text = serializeTelemetry(records)
    assert.equal(text.endsWith('\n'), true)
    assert.equal(text.split('\n').filter((line) => line.length > 0).length, records.length)
    assert.deepEqual(parseTelemetry(text), records)
  })

  it('rejects a bad version, a missing newline, and an empty line', () => {
    assert.throws(() => parseTelemetry('{"v":2,"type":"probe","runId":"r","ts":"t","seq":0}\n'))
    assert.throws(() => parseTelemetry('{"v":1,"type":"probe","runId":"r","ts":"t","seq":0}'))
    assert.throws(() => parseTelemetry('{"v":1,"type":"probe","runId":"r","ts":"t","seq":0}\n\n'))
  })

  it('serializes an empty batch as an empty string', () => {
    assert.equal(serializeTelemetry([]), '')
    assert.deepEqual(parseTelemetry(''), [])
  })
})
