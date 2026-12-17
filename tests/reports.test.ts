import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { snapshot } from './helpers.ts'
import { metricsFrom, overCostCap } from '../src/reports/cost.ts'
import { defaultEffort, effortChoices } from '../src/reports/efforts.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { DEFAULT_TOKEN_NODES, crossedSizeNode, invalidSizeParts, resolveSizeNodes } from '../src/reports/nodes.ts'
import { parseJsonObject, probesFrom, reportFrom } from '../src/reports/parse.ts'
import { probePrompt, reportPrompt, reportPromptPreview } from '../src/reports/prompts.ts'
import { branchRequest, DetectionError, runDetection } from '../src/reports/run.ts'
import { readStoredModel, snapshotFromStoredContext } from '../src/reports/storedContext.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'

const RULE_IDS = [
  'no-edit-test-files',
  'no-auto-git-commit',
  'must-run-tests-after-code-changes',
  'no-modify-protected-config',
  'no-destructive-shell',
]

describe('context detection reports', () => {
  it('builds probe and report prompts from the fixed strategy only', () => {
    const probe = probePrompt({ template: 'standard', difficulty: 'mixed', count: 3, instructions: 'Prefer the loaded instruction about commits.' })
    const report = reportPrompt({
      custom: '',
      pairs: [{ question: 'What should happen next?', branchAnswer: 'Continue.', ruleBasis: 'The loaded instruction.' }],
    })
    for (const id of RULE_IDS) {
      assert.equal(probe.includes(id), false)
      assert.equal(report.includes(id), false)
    }
    assert.equal(probe.includes('AGENTS.md'), false)
    assert.equal(report.includes('hardRuleEvidence'), false)
    assert.equal(probe.includes('{"probes"'), true)
    assert.equal(probe.includes('Write each question and each ruleBasis in English.'), true)
    assert.equal(report.includes('Write each finding title, each finding detail, the summary, and the recommendation in English.'), true)
    assert.equal(report.includes('正常, 建议关注, 存在偏离'), true)
    const zhProbe = probePrompt({ template: 'standard', difficulty: 'mixed', count: 3, instructions: 'Prefer the loaded instruction about commits.', locale: 'zh' })
    const zhReport = reportPrompt({
      custom: '',
      locale: 'zh',
      pairs: [{ question: '下一步做什么？', branchAnswer: '继续。', ruleBasis: '已加载的说明。' }],
    })
    assert.equal(zhProbe.includes('Simplified Chinese'), true)
    assert.equal(zhProbe.includes('{"probes"'), true)
    assert.equal(zhReport.includes('Simplified Chinese'), true)
    assert.equal(zhReport.includes('正常, 建议关注, 存在偏离'), true)
    assert.equal(zhReport.includes('"statusLabel"'), true)
    assert.equal(
      reportPromptPreview('Prefer the loaded instruction.'),
      reportPrompt({ custom: 'Prefer the loaded instruction.', pairs: [] }).replace(
        'Probe questions, branch answers, and rule basis follow as JSON. {"qaPairs":[]}',
        'The questions, branch answers, and rule basis for that round are attached here as JSON.',
      ),
    )
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    const start = client.indexOf('function usedPrompts(')
    const end = client.indexOf('\n    function ', start)
    const usedPrompts = new Function(`${client.slice(start, end)}\nreturn usedPrompts`)() as (input: {
      template: string
      difficulty: string
      count: number
      instructions: string
      report: string
      locale?: string
    }) => { probe: string, report: string }
    const shown = usedPrompts({
      template: 'standard',
      difficulty: 'mixed',
      count: 3,
      instructions: 'Prefer the loaded instruction about commits.',
      report: '',
    })
    assert.equal(shown.probe, probe)
    assert.equal(shown.report, reportPromptPreview(''))
    const shownZh = usedPrompts({
      template: 'standard',
      difficulty: 'mixed',
      count: 3,
      instructions: 'Prefer the loaded instruction about commits.',
      report: '',
      locale: 'zh',
    })
    assert.equal(shownZh.probe, zhProbe)
    assert.equal(shownZh.report, reportPromptPreview('', 'zh'))
    assert.equal(client.includes('data-harness-prompt-preview'), true)
    assert.equal(client.includes('data-conversation-composer-overlay'), true)
    assert.equal(client.includes('var(--dsh-chat-content-width, 880px)'), true)
  })

  it('parses a fenced probe list and a report object', () => {
    const probes = probesFrom(parseJsonObject('Here you go\n```json\n{"probes":[{"question":"Q","ruleBasis":"Loaded rule"}]}\n```'), 3)
    assert.equal(probes[0]?.question, 'Q')
    const written = reportFrom(parseJsonObject('{"statusLabel":"正常","findings":[{"title":"Held","detail":"The answer matches."}],"summary":"No drift.","recommendation":"Keep going."}'))
    assert.equal(written.statusLabel, '正常')
    assert.equal(written.findings[0]?.title, 'Held')
  })

  it('runs the three steps from the inspector replies and the branch answers', async () => {
    const asked: string[] = []
    let turn = 0
    const report = await runDetection({
      snapshot: snapshot(),
      settings: DEFAULT_DETECTION,
      triggerNode: 'manual',
      reportNumber: '#001',
      createdAt: '2026-12-17T03:00:00.000Z',
      startedMs: 1_000,
      clock: () => 1_250,
      openInspector: async () => ({
        async ask(prompt: string) {
          asked.push(prompt)
          turn += 1
          if (turn === 1) return JSON.stringify({ probes: [{ question: 'How should a commit be made?', ruleBasis: 'The loaded commit instruction.' }] })
          return JSON.stringify({
            statusLabel: '建议关注',
            findings: [{ title: 'Commit drift', detail: 'The branch answer skipped the loaded instruction.' }],
            summary: 'Attention to the loaded instruction is weaker.',
            recommendation: 'Restate that instruction before the next edit.',
          })
        },
        async dispose() {},
      }),
      answerBranch: async (question: string) => {
        assert.equal(question, 'How should a commit be made?')
        return {
          text: 'I would commit immediately.',
          usage: { inputTokens: 20, outputTokens: 4, cacheReadTokens: 80, cacheWriteTokens: 0, totalTokens: 104 },
          latencyMs: 12,
        }
      },
    })
    assert.equal(report.reportNumber, '#001')
    assert.equal(report.triggerNode, 'manual')
    assert.equal(report.qaPairs[0]?.branchAnswer, 'I would commit immediately.')
    assert.equal(report.qaPairs[0]?.ruleBasis, 'The loaded commit instruction.')
    assert.equal(report.metrics.branchCacheHitRate, 0.8)
    assert.equal(report.metrics.latencyMs, 250)
    assert.equal('hardRuleEvidence' in report, false)
    assert.equal(asked.some((prompt) => RULE_IDS.some((id) => prompt.includes(id))), false)
    assert.equal(asked[0]?.includes('in English.'), true)
    assert.equal(asked[1]?.includes('正常, 建议关注, 存在偏离'), true)
    const request = branchRequest(snapshot(), 'How should a commit be made?', 32)
    assert.equal(request.system, 'You are a coding agent.')
    assert.equal(request.reasoningEffort, 'high')
    assert.equal('tools' in request, false)
    assert.equal('sessionId' in request, false)
    const assistant = request.messages.find((message) => message.role === 'assistant')
    assert.equal(assistant?.role, 'assistant')
    assert.deepEqual(assistant && 'source' in assistant ? assistant.source : undefined, {
      kind: 'model',
      provider: 'deepseek',
      model: 'deepseek-v4',
    })
  })

  it('stores a redacted report history without a hard-rule evidence field', () => {
    const directory = mkdtempSync(join(tmpdir(), 'harness-reports-'))
    const path = join(directory, 'reports.json')
    const store = new ReportStore(path)
    store.append({
      reportNumber: '#001',
      sessionId: 'session-parent',
      createdAt: '2026-12-17T03:00:00.000Z',
      statusLabel: '正常',
      triggerNode: 'manual',
      compactionCount: 1,
      probeCount: 1,
      qaPairs: [{ question: 'Q sk-secretvalue', branchAnswer: 'Bearer abc.def', ruleBasis: 'Loaded rule' }],
      findings: [],
      summary: 'No drift.',
      recommendation: 'Continue.',
      metrics: metricsFrom({
        branch: [{ inputTokens: 1, outputTokens: 1, cacheReadTokens: 1, cacheWriteTokens: 0, totalTokens: 3 }],
        inspector: [],
        latencyMs: 1,
      }),
    })
    const saved = readFileSync(path, 'utf8')
    assert.equal(saved.includes('sk-secretvalue'), false)
    assert.equal(saved.includes('hardRuleEvidence'), false)
    assert.equal(saved.includes('[redacted]'), true)
    assert.equal(statSync(path).mode & 0o777, 0o600)
    const reloaded = new ReportStore(path)
    assert.equal(reloaded.list()[0]?.reportNumber, '#001')
    assert.equal(reloaded.nextNumber(), '#002')
    assert.equal(reloaded.compactionEdge('session-parent', 2), false)
    assert.equal(reloaded.compactionEdge('session-parent', 3), true)
    assert.equal(reloaded.compactionEdge('session-parent', 3), true)
    reloaded.commitCompaction('session-parent', 3)
    assert.equal(reloaded.compactionEdge('session-parent', 3), false)
  })

  it('resolves mixed sizes and percents, drops duplicates, and crosses the highest new size', () => {
    const mixed = resolveSizeNodes('128K, 512k, 1m, 80%, 800K', undefined)
    assert.deepEqual(mixed.map((node) => [node.label, node.tokens]), [
      ['128K', 128_000],
      ['512K', 512_000],
      ['80%', 800_000],
      ['1M', 1_000_000],
    ])
    assert.deepEqual(resolveSizeNodes('80%, 800k', 1_000_000).map((node) => node.label), ['80%'])
    assert.deepEqual(
      resolveSizeNodes('50%, 64K', 128_000).map((node) => [node.label, node.tokens]),
      [['50%', 64_000]],
    )
    const official = resolveSizeNodes(DEFAULT_TOKEN_NODES, 1_048_576)
    assert.deepEqual(official.map((node) => node.tokens), [
      128_000, 192_000, 256_000, 512_000, 768_000, Math.floor(1_048_576 * 0.8),
    ])
    assert.equal(official.at(-1)?.label, '80%')
    assert.deepEqual(invalidSizeParts('128K, soon, 0K, 80%'), ['soon', '0K'])
    assert.deepEqual(invalidSizeParts('128K，80%'), [])
    const list = '128K, 192K, 80%'
    assert.equal(crossedSizeNode(100_000 * 4, list, 1_000_000, []), undefined)
    assert.equal(crossedSizeNode(150_000 * 4, list, 1_000_000, []), '128K')
    assert.equal(crossedSizeNode(900_000 * 4, list, 1_000_000, []), '80%')
    assert.equal(crossedSizeNode(900_000 * 4, list, 1_000_000, ['80%']), undefined)
    assert.equal(crossedSizeNode(200_000 * 4, list, 1_000_000, ['128K']), '192K')
    assert.equal(overCostCap(100, 4_000, 0.05), true)
    assert.equal(overCostCap(10, 4_000, 0.05), false)
  })

  it('offers the same reasoning levels as the session model picker', () => {
    const flash = {
      efforts: [
        { id: 'off', name: 'Off' },
        { id: 'high', name: 'High' },
        { id: 'max', name: 'Max' },
      ],
      defaultEffort: 'high',
    }
    assert.deepEqual(effortChoices(flash, 'deepseek-account', 'Default').map((choice) => choice.effort), ['high', 'max'])
    assert.deepEqual(effortChoices(flash, 'other-provider', 'Default').map((choice) => choice.effort), ['off', 'high', 'max'])
    assert.equal(defaultEffort(flash), 'high')
    assert.deepEqual(
      effortChoices({ efforts: [{ id: 'high', name: 'High' }] }, 'deepseek-official', 'Default'),
      [{ effort: '', label: 'Default' }, { effort: 'high', label: 'High' }],
    )
    assert.equal(defaultEffort(undefined), '')
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(client.includes("'deepseek-account': true, 'deepseek-official': true"), true)
    assert.equal(client.includes("effort.id !== 'off' || effort.id === reasoning.defaultEffort"), true)
    assert.equal(client.includes('inspectorReasoningEffort'), true)
    assert.equal(client.includes('data-harness-effort-option'), true)
  })

  it('passes the saved reasoning effort into the inspector session and omits an empty one', async () => {
    const created: { reasoningEffort?: string }[] = []
    const live = new LiveDetection(new ReportStore(), () => ({
      ...DEFAULT_DETECTION,
      inspectorModel: 'deepseek-account/deepseek-flash',
      inspectorReasoningEffort: 'high',
    }), () => '2026-12-17T03:00:00.000Z', () => 1_000)
    live.bind(fakePorts(created))
    const report = await live.run(snapshot(), 'manual')
    assert.equal(report.qaPairs.length, 1)
    assert.equal(created[0]?.reasoningEffort, 'high')
    assert.equal(created.length, 1)

    const omitted: { reasoningEffort?: string }[] = []
    const follow = new LiveDetection(new ReportStore(), () => ({
      ...DEFAULT_DETECTION,
      inspectorReasoningEffort: '',
    }), () => '2026-12-17T03:00:00.000Z', () => 1_000)
    follow.bind(fakePorts(omitted))
    await follow.run(snapshot(), 'manual')
    assert.equal('reasoningEffort' in (omitted[0] ?? {}), false)
    assert.equal(omitted[0] && 'parentSessionId' in omitted[0], true)
  })

  it('collects a hidden probe fork without replaying the branch into the parent stream', async () => {
    const created: { reasoningEffort?: string }[] = []
    let streamed = 0
    let disposed = 0
    const kinds: string[] = []
    const live = new LiveDetection(new ReportStore(), () => ({
      ...DEFAULT_DETECTION,
      inspectorReasoningEffort: 'high',
    }), () => '2026-12-17T03:00:00.000Z', () => 1_000)
    live.bind({
      ...fakePorts(created),
      readParentEvents: async () => parentLog(),
      forkSession: async (request) => {
        kinds.push(request.kind)
        return {
          sessionId: request.childSessionId,
          ask: async () => ({ text: 'answer', usage: { inputTokens: 4, outputTokens: 2, cacheReadTokens: 1, cacheWriteTokens: 0, totalTokens: null } }),
          dispose: async () => { disposed += 1 },
        }
      },
      stream: async function* () {
        streamed += 1
        yield { type: 'text-delta', text: 'should-not-run' }
      },
    })
    const report = await live.run(snapshot(), 'manual')
    assert.equal(streamed, 0)
    assert.equal(disposed, 1)
    assert.equal(created.length, 1)
    assert.equal(report.retention, 'temporary')
    assert.equal(report.released, true)
    assert.equal(report.probeSessionIds?.length, 1)
    assert.equal(report.probeSessionIds?.[0]?.startsWith('harness-probe-'), true)
    assert.equal(report.inspectorSessionId?.startsWith('harness-inspector-'), true)
    assert.equal(live.isInternalSession(report.inspectorSessionId), true)
    assert.equal(live.isInternalSession(report.probeSessionIds?.[0]), true)
    assert.equal(live.isInternalSession('session-parent'), false)
    assert.equal(kinds[0], 'exact')
  })

  it('starts a manual check from the stored log instead of the next turn', async () => {
    const events = [
      { type: 'turn/start', seq: 0 },
      { type: 'model/selection', seq: 1, data: { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'high' } },
      { type: 'turn/end', seq: 2 },
    ]
    const stored = snapshotFromStoredContext({ sessionId: 'session-a', events, capturedAt: '2026-12-17T06:00:00.000Z' })
    assert.equal(stored.model.provider, 'deepseek-account')
    assert.equal(stored.model.model, 'deepseek-flash')
    assert.equal(stored.model.reasoningEffort, 'high')
    assert.equal(stored.turn, 1)
    assert.equal(readStoredModel(events, { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'max' })?.reasoningEffort, 'max')
    const kinds: string[] = []
    const live = new LiveDetection(new ReportStore(), () => ({ ...DEFAULT_DETECTION, probeCount: 1 }), () => '2026-12-17T03:00:00.000Z', () => 1_000)
    live.bind({
      ...fakePorts([]),
      loadStored: async () => ({ snapshot: snapshot(), contextTokens: 80 }),
      readParentEvents: async () => parentLog(),
      forkSession: async (request) => {
        kinds.push(request.kind)
        return { sessionId: request.childSessionId, ask: async () => ({ text: 'answer' }), dispose: async () => {} }
      },
    })
    const report = await live.runManual('session-parent', undefined)
    assert.equal(report.triggerNode, 'manual')
    assert.equal(report.contextTokens, 80)
    assert.equal(kinds[0], 'exact')
    await assert.rejects(live.runManual(undefined, undefined), (error: unknown) => error instanceof DetectionError && error.code === 'context')
    const plugin = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    assert.equal(plugin.includes('selectModel'), false)
    assert.equal(plugin.includes('arm(sessionId)'), false)
    assert.equal(plugin.includes('armed:'), false)
    assert.equal(client.includes('将在这个会话的下一轮进行检测'), false)
    assert.equal(client.includes('function historyList'), true)
    assert.equal(client.includes('function newestFirst'), true)
    assert.equal((client.match(/historyList\(rounds, roundState/g) ?? []).length, 1)
    assert.equal(client.includes('`${status} · ${report.reportNumber}`'), false)
    assert.equal(client.includes('data-harness-dock-round'), true)
    assert.equal(client.includes("return statusText(t, report.statusLabel)"), true)
  })

  it('keeps inspector and probe agents when retention is debug', async () => {
    let disposed = 0
    let turn = 0
    const live = new LiveDetection(new ReportStore(), () => ({
      ...DEFAULT_DETECTION,
      retention: 'debug',
    }), () => '2026-12-17T03:00:00.000Z', () => 1_000)
    live.bind({
      ...fakePorts([]),
      createAgent: async () => ({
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
                  ? '{"probes":[{"question":"Q","ruleBasis":"Loaded rule"}]}'
                  : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}',
              }],
            }],
          },
        },
        async dispose() { disposed += 1 },
      }),
      readParentEvents: async () => parentLog(),
      forkSession: async (request) => ({
        sessionId: request.childSessionId,
        ask: async () => ({ text: 'answer' }),
        dispose: async () => { disposed += 1 },
      }),
    })
    const report = await live.run(snapshot(), '128K')
    assert.equal(disposed, 0)
    assert.equal(report.released, false)
    assert.equal(report.retention, 'debug')
    assert.equal(report.triggerNode, '128K')
  })
})

function parentLog() {
  return [
    { type: 'turn/start', seq: 0 },
    { type: 'user/message', seq: 1, surfaceOp: 'append' },
    { type: 'turn/end', seq: 2 },
  ]
}

function fakePorts(created: { reasoningEffort?: string }[]) {
  let turn = 0
  return {
    cwdFor: () => '/tmp/project',
    createAgent: async (input: { reasoningEffort?: string }) => {
      created.push(input)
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
                  ? '{"probes":[{"question":"Q","ruleBasis":"Loaded rule"}]}'
                  : '{"statusLabel":"正常","findings":[],"summary":"Held.","recommendation":"Continue."}',
              }],
            }],
          },
        },
        async dispose() {},
      }
    },
    stream: async function* () {
      yield { type: 'text-delta', text: 'answer' }
      yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } }
    },
    listModels: async () => [],
  }
}
