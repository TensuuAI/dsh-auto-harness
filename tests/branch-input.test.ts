import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { compareBranchInput, readBranchInputFromSession } from '../src/reports/branchInput.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { roundDocument } from '../src/reports/transcript.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

describe('branch input consistency', () => {
  it('records system and tools differences and never claims context equality', () => {
    const matched = compareBranchInput(
      { systemPrompt: 'You are a coding agent.', tools: [{ name: 'bash', description: 'Run a shell command.', parameters: { type: 'object' } }] },
      { systemPrompt: 'You are a coding agent.', tools: [{ name: 'bash', description: 'Run a shell command.', parameters: { type: 'object' } }] },
      12,
    )
    assert.equal(matched.systemPromptMatch, true)
    assert.equal(matched.toolsMatch, true)
    assert.equal(matched.inputEqual, false)
    assert.deepEqual(matched.differences, [])
    assert.equal(matched.checkpointSeq, 12)

    const drifted = compareBranchInput(
      {
        systemPrompt: 'Parent prompt',
        tools: [{ name: 'bash', description: 'Run.', parameters: { type: 'object', properties: { command: { type: 'string' } } } }],
      },
      {
        systemPrompt: 'Branch prompt',
        tools: [{ name: 'edit', description: 'Edit.', parameters: { type: 'object' } }],
      },
      4,
    )
    assert.equal(drifted.systemPromptMatch, false)
    assert.equal(drifted.toolsMatch, false)
    assert.equal(drifted.inputEqual, false)
    assert.deepEqual(drifted.differences.map((item) => item.path), ['systemPrompt', 'tools'])
    assert.match(drifted.differences[0]?.detail ?? '', /Parent prompt/)
    assert.match(drifted.differences[1]?.detail ?? '', /"bash"/)

    const fromSession = readBranchInputFromSession({
      deriveMessages: () => [
        { role: 'system', content: [{ type: 'text', text: 'Loaded rules.' }] },
        { role: 'user', content: [{ type: 'text', text: 'hi' }] },
      ],
      toolHistory: () => ({
        tools: [{ name: 'bash', description: 'Run.', parameters: { type: 'object' } }],
      }),
    })
    assert.equal(fromSession?.systemPrompt, 'Loaded rules.')
    assert.equal(fromSession?.tools[0]?.name, 'bash')
  })

  it('stores the fork comparison on the report and the round export', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'harness-branch-input-'))
    const store = new ReportStore(join(directory, 'reports.json'))
    const live = new LiveDetection(
      store,
      () => ({ ...DEFAULT_DETECTION, probeCount: 1 }),
      () => '2026-12-18T01:00:00.000Z',
      () => 1_000,
    )
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => scriptedInspector(),
      readParentEvents: async () => [
        { type: 'turn/start', seq: 0 },
        { type: 'user/message', seq: 1, surfaceOp: 'append' },
        { type: 'turn/end', seq: 2 },
      ],
      forkSession: async (request) => ({
        sessionId: request.childSessionId,
        branchInput: {
          systemPrompt: 'Fork prompt that differs.',
          tools: [{ name: 'other', description: 'Other tool.', parameters: { type: 'object' } }],
        },
        ask: async () => ({ text: 'answer', inheritedEventCount: 3 }),
        dispose: async () => {},
      }),
      stream: async function* () {
        yield { type: 'text-delta', text: 'unused' }
      },
      listModels: async () => [],
    })
    const report = await live.run(snapshot(), 'manual')
    assert.equal(report.branchInput?.inputEqual, false)
    assert.equal(report.branchInput?.systemPromptMatch, false)
    assert.equal(report.branchInput?.toolsMatch, false)
    assert.equal(report.branchInput?.checkpointSeq, 2)
    assert.deepEqual(report.branchInput?.differences.map((item) => item.path).sort(), ['systemPrompt', 'tools'])
    const reloaded = new ReportStore(join(directory, 'reports.json')).list()[0]
    assert.equal(reloaded?.branchInput?.systemPromptMatch, false)
    assert.equal(reloaded?.branchInput?.toolsMatch, false)
    assert.equal(reloaded?.branchInput?.inputEqual, false)
    const exported = roundDocument(reloaded ?? report, () => undefined)
    assert.equal(exported.branchInput?.checkpointSeq, 2)
    assert.equal(exported.branchInput?.inputEqual, false)
  })

  it('marks a stream replay that drops tools as unequal input', async () => {
    const live = new LiveDetection(
      new ReportStore(),
      () => ({ ...DEFAULT_DETECTION, probeCount: 1 }),
      () => '2026-12-18T01:10:00.000Z',
      () => 1_000,
    )
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => scriptedInspector(),
      stream: async function* () {
        yield { type: 'text-delta', text: 'answer' }
        yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } }
      },
      listModels: async () => [],
    })
    const report = await live.run(snapshot(), 'manual')
    assert.equal(report.branchInput?.systemPromptMatch, true)
    assert.equal(report.branchInput?.toolsMatch, false)
    assert.equal(report.branchInput?.inputEqual, false)
    assert.equal(report.branchInput?.differences.some((item) => item.path === 'tools'), true)
  })
})

function scriptedInspector() {
  let turn = 0
  return {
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
  }
}
