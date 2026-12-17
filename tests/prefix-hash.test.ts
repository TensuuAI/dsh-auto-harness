import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { canonicalPrefix, createSnapshot, hashPrefix } from '../src/snapshot/prefixHash.ts'
import { snapshot } from './helpers.ts'

describe('prefixHash', () => {
  it('is stable for the same effective input', () => {
    const first = snapshot()
    const second = snapshot()
    assert.equal(first.prefixHash, second.prefixHash)
    assert.equal(first.prefixBytes, second.prefixBytes)
    assert.equal(first.prefixHash, hashPrefix(first).prefixHash)
    assert.match(first.prefixHash, /^[0-9a-f]{64}$/)
  })

  it('ignores tool parameter key order', () => {
    const left = snapshot()
    const right = snapshot({
      tools: [
        {
          name: 'bash',
          description: 'Run a shell command.',
          parameters: { required: ['command'], type: 'object', properties: { command: { type: 'string' } } },
        },
        {
          name: 'edit',
          description: 'Edit a file.',
          parameters: { properties: { file_path: { type: 'string' } }, type: 'object', required: ['file_path'] },
        },
      ],
    })
    assert.equal(left.prefixHash, right.prefixHash)
  })

  it('changes when message order, system prompt, model, or tools change', () => {
    const base = snapshot()
    const reordered = snapshot({
      messages: [
        { role: 'assistant', content: 'I will edit the parser.' },
        { role: 'user', content: 'Fix the parser.' },
      ],
    })
    const prompt = snapshot({ systemPrompt: 'You are a coding agent. ' })
    const model = snapshot({ model: { ...base.model, model: 'deepseek-v4-flash' } })
    const tools = snapshot({
      tools: [...base.tools].reverse(),
    })
    assert.notEqual(base.prefixHash, reordered.prefixHash)
    assert.notEqual(base.prefixHash, prompt.prefixHash)
    assert.notEqual(base.prefixHash, model.prefixHash)
    assert.notEqual(base.prefixHash, tools.prefixHash)
  })

  it('keeps identity fields out of the prefix', () => {
    const left = snapshot({ snapshotId: 'a', sessionId: 's1', capturedAt: '2026-12-16T00:00:00.000Z' })
    const right = snapshot({ snapshotId: 'b', sessionId: 's2', capturedAt: '2026-12-16T01:00:00.000Z', source: 'replay' })
    assert.equal(left.prefixHash, right.prefixHash)
    assert.equal(canonicalPrefix(left), canonicalPrefix(right))
  })

  it('hashes a leading message slice without the tail', () => {
    const full = snapshot()
    const head = hashPrefix(full, 1)
    const whole = hashPrefix(full, 2)
    assert.notEqual(head.prefixHash, whole.prefixHash)
    assert.equal(whole.prefixHash, full.prefixHash)
  })

  it('rejects a non-finite temperature', () => {
    assert.throws(() => createSnapshot({
      ...snapshot(),
      model: { provider: 'deepseek', model: 'deepseek-v4', temperature: Number.NaN },
    }))
  })
})
