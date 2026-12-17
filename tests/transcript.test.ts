import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { zstdCompressSync } from 'node:zlib'
import { readSessionTranscript, roundDocument, transcriptFromLog } from '../src/reports/transcript.ts'
import type { DetectionReport } from '../src/reports/types.ts'

const inspectorId = 'harness-inspector-11111111-1111-1111-1111-111111111111'
const probeId = 'harness-probe-22222222-2222-2222-2222-222222222222'

function report(): DetectionReport {
  return {
    reportNumber: '#007',
    sessionId: 'session-parent',
    createdAt: '2026-12-17T07:29:00.000Z',
    statusLabel: '正常',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 1,
    qaPairs: [{ question: 'What is the rule?', branchAnswer: 'The loaded rule.', ruleBasis: 'The loaded instruction.' }],
    findings: [],
    summary: 'No drift.',
    recommendation: 'Keep going.',
    metrics: {
      branchCacheHitRate: null,
      inputTokens: 1,
      cacheReadTokens: 0,
      outputTokens: 1,
      extraTokens: 1,
      estimatedCostUsd: 0,
      latencyMs: 1,
    },
    inspectorSessionId: inspectorId,
    probeSessionIds: [probeId],
  }
}

describe('round export transcripts', () => {
  it('keeps the inspector prompts and only the probe branch turns', () => {
    const inspector = transcriptFromLog(inspectorId, Buffer.from([
      JSON.stringify({ type: 'session', origin: 'subagent', parentSession: 'session-parent' }),
      JSON.stringify({ type: 'user/message', seq: 1, data: { role: 'user', content: [{ type: 'text', text: 'Write 3 probe questions.' }] } }),
      JSON.stringify({ type: 'assistant/message', seq: 2, data: { message: { role: 'assistant', content: [{ type: 'reasoning', text: 'hidden' }, { type: 'text', text: '{"probes":[]}' }] } } }),
    ].join('\n')))
    const probe = transcriptFromLog(probeId, Buffer.from([
      JSON.stringify({ type: 'session', origin: 'subagent', parentSession: 'session-parent' }),
      JSON.stringify({ type: 'user/message', seq: 1, data: { role: 'user', content: [{ type: 'text', text: 'inherited parent turn' }] } }),
      JSON.stringify({ type: 'session/end-seed', seq: 2 }),
      JSON.stringify({ type: 'user/message', seq: 3, data: { role: 'user', content: [{ type: 'text', text: 'What is the rule?' }] } }),
      JSON.stringify({ type: 'assistant/message', seq: 4, data: { message: { role: 'assistant', content: [{ type: 'text', text: 'The loaded rule.' }] } } }),
    ].join('\n')))
    assert.equal(inspector.messages[0]?.text, 'Write 3 probe questions.')
    assert.equal(inspector.messages[1]?.text, '{"probes":[]}')
    assert.equal(probe.messages.some((message) => message.text === 'inherited parent turn'), false)
    assert.deepEqual(probe.messages.map((message) => message.text), ['What is the rule?', 'The loaded rule.'])
    const document = roundDocument(report(), (id) => id === inspectorId ? inspector : id === probeId ? probe : undefined)
    assert.equal(document.format, 'dsh-auto-harness-round-v1')
    assert.equal(document.inspector.messages.length, 2)
    assert.equal(document.probes[0]?.messages[1]?.text, 'The loaded rule.')
    assert.equal(roundDocument(report(), () => undefined).probes[0]?.unavailable, true)
  })

  it('reads a stored inspector log and a stored probe log', () => {
    const home = mkdtempSync(join(tmpdir(), 'harness-export-'))
    const inspectorLog = [
      JSON.stringify({ type: 'user/message', seq: 1, data: { role: 'user', content: [{ type: 'text', text: 'Write the questions.' }] } }),
    ].join('\n')
    const probeLog = [
      JSON.stringify({ type: 'session/end-seed', seq: 1 }),
      JSON.stringify({ type: 'assistant/message', seq: 2, data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Branch answer.' }] } } }),
    ].join('\n')
    mkdirSync(join(home, 'sessions', '--home-ubuntu--', inspectorId), { recursive: true })
    mkdirSync(join(home, 'sessions', '--home-ubuntu--', probeId), { recursive: true })
    writeFileSync(join(home, 'sessions', '--home-ubuntu--', inspectorId, 'session.v4.jsonl'), inspectorLog)
    writeFileSync(join(home, 'sessions', '--home-ubuntu--', probeId, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(probeLog)))
    assert.equal(readSessionTranscript(home, inspectorId)?.messages[0]?.text, 'Write the questions.')
    assert.equal(readSessionTranscript(home, probeId)?.messages[0]?.text, 'Branch answer.')
    assert.equal(readSessionTranscript(home, '../session-parent'), undefined)
    const plugin = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(plugin.includes("path: EXPORT_PATH"), true)
    assert.equal(plugin.includes('selectModel'), false)
    assert.equal(client.includes('data-harness-export-round'), true)
  })
})
