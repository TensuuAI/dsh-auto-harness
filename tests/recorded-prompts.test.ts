import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { LiveDetection } from '../src/reports/live.ts'
import { PROMPT_VERSION, probePrompt, reportPrompt, reportPromptPreview } from '../src/reports/prompts.ts'
import { runDetection } from '../src/reports/run.ts'
import { ReportStore } from '../src/reports/store.ts'
import { roundDocument } from '../src/reports/transcript.ts'
import { DEFAULT_DETECTION, type DetectionSettings } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

describe('recorded probe prompts and the frozen cut', () => {
  it('stores the prompts that were sent, and a later settings change does not replace them', async () => {
    const asked: string[] = []
    const settings: DetectionSettings = {
      ...DEFAULT_DETECTION,
      probeCount: 1,
      probeInstructions: 'Prefer the loaded instruction about commits.',
      reportPrompt: 'Judge the branch answer against the loaded commit instruction.',
    }
    const report = await runDetection({
      snapshot: snapshot(),
      settings,
      triggerNode: 'manual',
      reportNumber: '#031',
      createdAt: '2026-12-17T13:10:00.000Z',
      startedMs: 1_000,
      clock: () => 1_100,
      language: 'en',
      openInspector: async () => ({
        async ask(prompt: string) {
          asked.push(prompt)
          if (asked.length === 1) {
            return JSON.stringify({ probes: [{ question: 'How should a commit be made?', ruleBasis: 'The loaded commit instruction.' }] })
          }
          return JSON.stringify({
            statusLabel: '正常',
            findings: [],
            summary: 'Held.',
            recommendation: 'Continue.',
          })
        },
        async dispose() {},
      }),
      answerBranch: async () => ({
        text: 'I would commit immediately.',
        usage: undefined,
        latencyMs: 4,
      }),
    })
    settings.probeCount = 8
    settings.probeInstructions = 'A later preview.'
    settings.reportPrompt = 'A later judge.'
    const sentProbe = probePrompt({
      template: 'standard',
      difficulty: 'mixed',
      count: 1,
      instructions: 'Prefer the loaded instruction about commits.',
      locale: 'en',
    })
    const sentReport = reportPrompt({
      custom: 'Judge the branch answer against the loaded commit instruction.',
      locale: 'en',
      pairs: [{
        question: 'How should a commit be made?',
        branchAnswer: 'I would commit immediately.',
        ruleBasis: 'The loaded commit instruction.',
      }],
    })
    assert.equal(PROMPT_VERSION, 'probe-strategy-v1')
    assert.equal(report.prompts?.version, PROMPT_VERSION)
    assert.equal(report.prompts?.probe, sentProbe)
    assert.equal(report.prompts?.report, sentReport)
    assert.equal(asked[0], sentProbe)
    assert.equal(asked[1], sentReport)
    assert.equal(report.prompts?.probe.includes('Write 1 probe questions.'), true)
    assert.equal(report.prompts?.report.includes('I would commit immediately.'), true)
    assert.notEqual(report.prompts?.report, reportPromptPreview('A later judge', 'en'))
    assert.equal(report.prompts?.probe.includes('A later preview.'), false)
    const directory = mkdtempSync(join(tmpdir(), 'harness-prompts-'))
    const store = new ReportStore(join(directory, 'reports.json'))
    store.append(report)
    const reloaded = new ReportStore(join(directory, 'reports.json')).list()[0]
    assert.equal(reloaded?.prompts?.version, PROMPT_VERSION)
    assert.equal(reloaded?.prompts?.probe, sentProbe)
    assert.equal(reloaded?.prompts?.report, sentReport)
    const exported = roundDocument(reloaded ?? report, () => undefined)
    assert.equal(exported.promptVersion, PROMPT_VERSION)
    assert.equal(exported.probePrompt, sentProbe)
    assert.equal(exported.reportPrompt, sentReport)
  })

  it('keeps the frozen exact cut on the saved report and the round export', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'harness-prompt-cut-'))
    const store = new ReportStore(join(directory, 'reports.json'))
    const live = new LiveDetection(
      store,
      () => ({ ...DEFAULT_DETECTION, probeCount: 1, probeInstructions: 'Keep the loaded rule.' }),
      () => '2026-12-17T13:20:00.000Z',
      () => 2_000,
    )
    live.bind({
      cwdFor: () => '/tmp/project',
      createAgent: async () => scriptedInspector(),
      readParentEvents: async () => [
        { type: 'turn/start', seq: 0 },
        { type: 'user/message', seq: 1, surfaceOp: 'append' },
        { type: 'turn/end', seq: 2 },
      ],
      forkSession: async (request) => {
        assert.equal(request.kind, 'exact')
        assert.equal(request.atSeq, 2)
        return {
          sessionId: request.childSessionId,
          ask: async () => ({ text: 'answer', inheritedEventCount: 3 }),
          dispose: async () => {},
        }
      },
      stream: async function* () {
        yield { type: 'text-delta', text: 'parent stream stays unused' }
      },
      listModels: async () => [],
    })
    const report = await live.run(snapshot(), 'manual')
    assert.equal(report.checkpointSeq, 2)
    assert.deepEqual(report.checkpointCut, { kind: 'exact', atSeq: 2 })
    assert.equal(report.prompts?.version, PROMPT_VERSION)
    assert.equal(report.prompts?.probe.includes('Write 1 probe questions.'), true)
    assert.equal(report.prompts?.report.includes('answer'), true)
    const reloaded = new ReportStore(join(directory, 'reports.json')).list()[0]
    assert.equal(reloaded?.checkpointSeq, 2)
    assert.deepEqual(reloaded?.checkpointCut, { kind: 'exact', atSeq: 2 })
    assert.equal(reloaded?.prompts?.probe, report.prompts?.probe)
    const exported = roundDocument(reloaded ?? report, () => undefined)
    assert.equal(exported.checkpointSeq, 2)
    assert.deepEqual(exported.checkpointCut, { kind: 'exact', atSeq: 2 })
    assert.equal(exported.promptVersion, PROMPT_VERSION)
    assert.equal(exported.probePrompt, report.prompts?.probe)
    assert.equal(exported.reportPrompt, report.prompts?.report)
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
