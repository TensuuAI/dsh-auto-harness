import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { snapshot } from './helpers.ts'
import { LiveDetection, type LivePorts } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION, type DetectionReport } from '../src/reports/types.ts'

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
const CACHE_ROOT = join(REPO_ROOT, 'node_modules', '.cache')
const CLIENT = readFileSync(join(REPO_ROOT, 'client.js'), 'utf8')

type InspectorInput = Parameters<LivePorts['createAgent']>[0]
type InspectorModel = { provider: string, model: string, reasoningEffort?: string }

function catalog(language: 'zh' | 'en'): Record<string, string> {
  const body = JSON.parse(readFileSync(join(REPO_ROOT, 'locale', `${language}.json`), 'utf8')) as {
    strings: Record<string, string>
  }
  return body.strings
}

function displayHelpers() {
  const names = ['modelRoute', 'configuredInspectorLine', 'inspectorModelLine', 'checkedModelLine']
  const source = names.map((name) => {
    const start = CLIENT.indexOf(`    function ${name}(`)
    assert.ok(start > 0, `missing client helper ${name}`)
    return CLIENT.slice(start, CLIENT.indexOf('\n    }', start) + 6)
  }).join('\n')
  return new Function(`${source}\nreturn { modelRoute, configuredInspectorLine, inspectorModelLine, checkedModelLine }`)() as {
    modelRoute(provider?: unknown, model?: unknown, effort?: unknown): string
    configuredInspectorLine(t: (key: string) => string, settings?: Record<string, unknown>): string
    inspectorModelLine(t: (key: string) => string, report?: Partial<DetectionReport>, settings?: Record<string, unknown>): string
    checkedModelLine(t: (key: string) => string, report?: Partial<DetectionReport>): string
  }
}

function fakePorts(
  created: InspectorInput[],
  resolve: (input: InspectorInput) => InspectorModel,
): LivePorts {
  let turn = 0
  return {
    cwdFor: () => '/tmp/project',
    createAgent: async (input) => {
      created.push(input)
      const used = resolve(input)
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
            requestHeader: () => ({
              config: {
                provider: used.provider,
                model: used.model,
                ...used.reasoningEffort === undefined ? {} : { reasoningEffort: used.reasoningEffort },
              },
              ...input.reasoningEffort === undefined && used.reasoningEffort !== undefined
                ? { adapterDefaults: { reasoningEffort: true } }
                : {},
            }),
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

function liveFor(store: ReportStore, settings: Partial<typeof DEFAULT_DETECTION>): LiveDetection {
  return new LiveDetection(
    store,
    () => ({ ...DEFAULT_DETECTION, probeCount: 1, ...settings }),
    () => '2026-12-19T09:00:00.000Z',
    () => 1_000,
  )
}

function baseReport(overrides: Partial<DetectionReport> = {}): DetectionReport {
  return {
    reportNumber: '#700',
    sessionId: 'session-a',
    createdAt: '2026-12-19T09:00:00.000Z',
    statusLabel: '正常',
    triggerNode: 'manual',
    compactionCount: 0,
    probeCount: 1,
    qaPairs: [{ question: 'Q', branchAnswer: 'A', ruleBasis: 'R' }],
    findings: [],
    summary: 'Held.',
    recommendation: 'Continue.',
    metrics: {
      branchCacheHitRate: null,
      inputTokens: 1,
      cacheReadTokens: 0,
      outputTokens: 1,
      extraTokens: 2,
      estimatedCostUsd: null,
      latencyMs: 1,
    },
    ...overrides,
  }
}

describe('inspector model attribution', () => {
  it('stores the resolved inspector route apart from the checked model in every retention mode', async () => {
    for (const retention of ['temporary', 'debug', 'research'] as const) {
      const directory = mkdtempSync(join(CACHE_ROOT, `model-attribution-${retention}-`))
      const path = join(directory, 'reports.json')
      const store = new ReportStore(path)
      const created: InspectorInput[] = []
      const live = liveFor(store, {
        retention,
        inspectorModel: 'magpie/group/coder-fast',
        inspectorReasoningEffort: 'max',
      })
      live.bind(fakePorts(created, (input) => ({
        provider: input.provider,
        model: input.model,
        reasoningEffort: input.reasoningEffort ?? 'medium',
      })))
      const report = await live.run(snapshot(), 'manual')
      assert.deepEqual(created.map(({ provider, model }) => `${provider}/${model}`), ['magpie/group/coder-fast'])
      assert.equal(created[0]?.reasoningEffort, 'max')
      assert.equal(report.inspectorModelProvider, 'magpie')
      assert.equal(report.inspectorModelName, 'group/coder-fast')
      assert.equal(report.inspectorReasoningEffort, 'max')
      assert.equal(report.modelProvider, 'deepseek')
      assert.equal(report.modelName, 'deepseek-v4')
      assert.equal(report.reasoningEffort, 'high')
      const reloaded = new ReportStore(path).list().find((item) => item.reportNumber === report.reportNumber)
      assert.equal(reloaded?.inspectorModelProvider, 'magpie')
      assert.equal(reloaded?.inspectorModelName, 'group/coder-fast')
      assert.equal(reloaded?.inspectorReasoningEffort, 'max')
      assert.equal(reloaded?.modelProvider, 'deepseek')
      assert.equal(reloaded?.modelName, 'deepseek-v4')
      assert.equal(reloaded?.reasoningEffort, 'high')
    }
  })

  it('records a followed route and its materialized provider default effort', async () => {
    const directory = mkdtempSync(join(CACHE_ROOT, 'model-attribution-follow-'))
    const store = new ReportStore(join(directory, 'reports.json'))
    const created: InspectorInput[] = []
    const live = liveFor(store, { inspectorModel: '', inspectorReasoningEffort: '' })
    live.bind(fakePorts(created, (input) => ({
      provider: input.provider,
      model: input.model,
      reasoningEffort: 'medium',
    })))
    const report = await live.run(snapshot(), 'manual')
    assert.equal(created[0]?.provider, 'deepseek')
    assert.equal(created[0]?.model, 'deepseek-v4')
    assert.equal('reasoningEffort' in (created[0] ?? {}), false)
    assert.equal(report.inspectorModelProvider, 'deepseek')
    assert.equal(report.inspectorModelName, 'deepseek-v4')
    assert.equal(report.inspectorReasoningEffort, 'medium')
    assert.equal(report.modelProvider, 'deepseek')
    assert.equal(report.modelName, 'deepseek-v4')
    assert.equal(report.reasoningEffort, 'high')
    assert.notEqual(report.inspectorReasoningEffort, report.reasoningEffort)
  })

  it('persists new attribution fields and keeps legacy rows without them', () => {
    const directory = mkdtempSync(join(CACHE_ROOT, 'model-attribution-store-'))
    const path = join(directory, 'reports.json')
    const store = new ReportStore(path)
    store.append(baseReport({ reportNumber: '#701' }))
    store.append(baseReport({
      reportNumber: '#702',
      modelProvider: 'magpie',
      modelName: 'auto/gpt-6.3-astra',
      reasoningEffort: 'medium',
      inspectorModelProvider: 'magpie',
      inspectorModelName: 'group/coder-fast',
      inspectorReasoningEffort: 'max',
    }))
    const listed = new ReportStore(path).list()
    const legacy = listed.find((item) => item.reportNumber === '#701')
    const recorded = listed.find((item) => item.reportNumber === '#702')
    assert.equal(legacy?.inspectorModelProvider, undefined)
    assert.equal(legacy?.inspectorModelName, undefined)
    assert.equal(legacy?.inspectorReasoningEffort, undefined)
    assert.equal(recorded?.inspectorModelProvider, 'magpie')
    assert.equal(recorded?.inspectorModelName, 'group/coder-fast')
    assert.equal(recorded?.inspectorReasoningEffort, 'max')
    const transported = JSON.parse(JSON.stringify(listed)) as DetectionReport[]
    const sent = transported.find((item) => item.reportNumber === '#702')
    assert.equal(sent?.inspectorModelProvider, 'magpie')
    assert.equal(sent?.inspectorModelName, 'group/coder-fast')
    assert.equal(sent?.inspectorReasoningEffort, 'max')
  })

  it('separates the inspector model from the checked model and uses recorded history', () => {
    const helpers = displayHelpers()
    const zh = catalog('zh')
    const en = catalog('en')
    const tzh = (key: string) => zh[key] ?? key
    const ten = (key: string) => en[key] ?? key
    const current = { inspectorModel: 'magpie/group/coder-fast', inspectorReasoningEffort: 'max' }
    const report: DetectionReport = baseReport({
      reportNumber: '#703',
      modelProvider: 'magpie',
      modelName: 'auto/gpt-6.3-astra',
      reasoningEffort: 'medium',
      inspectorModelProvider: 'magpie',
      inspectorModelName: 'group/coder-fast',
      inspectorReasoningEffort: 'max',
    })
    assert.equal(helpers.inspectorModelLine(tzh, report, current), 'magpie/group/coder-fast · max')
    assert.equal(helpers.checkedModelLine(tzh, report), 'magpie/auto/gpt-6.3-astra · medium')
    assert.equal(helpers.inspectorModelLine(ten, report, { inspectorModel: 'other/model', inspectorReasoningEffort: 'low' }), 'magpie/group/coder-fast · max')
    assert.equal(helpers.checkedModelLine(ten, report), 'magpie/auto/gpt-6.3-astra · medium')

    const legacy = baseReport({ reportNumber: '#704', modelProvider: 'auto', modelName: 'gpt-6.3-astra', reasoningEffort: 'medium' })
    assert.equal(helpers.inspectorModelLine(tzh, legacy, current), '未记录')
    assert.equal(helpers.inspectorModelLine(ten, legacy, current), 'Not recorded')
    assert.equal(helpers.checkedModelLine(tzh, legacy), 'auto/gpt-6.3-astra · medium')

    const historical = baseReport({
      reportNumber: '#705',
      modelProvider: 'auto',
      modelName: 'gpt-6.3-astra',
      reasoningEffort: 'medium',
      experiment: {
        retention: 'research',
        snapshotId: 'snap-1',
        inspectorSessionId: 'harness-inspector-1',
        probeSessionIds: [],
        inspectorModel: 'magpie/group/coder-fast',
        inspectorReasoningEffort: 'max',
        probeCount: 1,
      },
    })
    assert.equal(helpers.inspectorModelLine(tzh, historical, current), 'magpie/group/coder-fast · max')

    const followed = baseReport({
      reportNumber: '#706',
      modelProvider: 'auto',
      modelName: 'gpt-6.3-astra',
      reasoningEffort: 'medium',
      experiment: {
        retention: 'research',
        snapshotId: 'snap-1',
        inspectorSessionId: 'harness-inspector-1',
        probeSessionIds: [],
        inspectorModel: '',
        inspectorReasoningEffort: '',
        probeCount: 1,
      },
    })
    assert.equal(helpers.inspectorModelLine(tzh, followed, current), 'auto/gpt-6.3-astra')
    assert.equal(helpers.checkedModelLine(tzh, followed), 'auto/gpt-6.3-astra · medium')

    assert.equal(helpers.inspectorModelLine(tzh, undefined, current), 'magpie/group/coder-fast · max')
    assert.equal(helpers.inspectorModelLine(tzh, undefined, { inspectorModel: '', inspectorReasoningEffort: '' }), '跟当前会话一样')
    assert.equal(helpers.checkedModelLine(tzh, undefined), '未记录')
  })

  it('shows the two recorded models in the panel, history detail, and dock', () => {
    assert.equal(CLIENT.includes("metric(h, t('inspectorModel'), inspectorModelLine(t, report, settings), 'inspector-model')"), true)
    assert.equal(CLIENT.includes("metric(h, t('checkedModel'), checkedModelLine(t, report), 'checked-model')"), true)
    assert.equal(CLIENT.includes("t('inspectorModel')"), true)
    assert.equal(CLIENT.includes("t('checkedModel')"), true)
    assert.equal(CLIENT.includes("'data-harness-inspector-model-config': 'yes'"), true)
    assert.equal(CLIENT.includes("'data-harness-model-config': 'yes'"), true)
    assert.equal(CLIENT.includes("'data-harness-dock-model': 'inspector'"), true)
    assert.equal(CLIENT.includes("'data-harness-dock-model': 'checked'"), true)
    const zh = catalog('zh')
    const en = catalog('en')
    assert.equal(zh.inspectorModel, '检查模型')
    assert.equal(en.inspectorModel, 'Inspector model')
    assert.equal(zh.checkedModel, '被检查模型')
    assert.equal(en.checkedModel, 'Checked model')
    assert.equal(zh.modelNotRecorded, '未记录')
    assert.equal(en.modelNotRecorded, 'Not recorded')
  })
})