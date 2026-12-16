import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ProbeBank } from '../src/inspector/probeBank.ts'
import { assertIsolatedMetadata } from '../src/inspector/isolation.ts'
import {
  assertInspectorCreateCall,
  buildInspectorCreateCall,
  openInspectorSession,
  renderInspectorPrompt,
} from '../src/inspector/session.ts'
import { resolveTemplate } from '../src/templates/index.ts'
import type { StoredProbe } from '../src/inspector/probeBank.ts'

function metadata(extra: { [key: string]: unknown } = {}): { [key: string]: unknown } {
  return {
    snapshotId: 'snap-1',
    detectionPrompt: 'Check the workflow.',
    subjectModel: { provider: 'deepseek', model: 'deepseek-v4', reasoningEffort: 'high' },
    contextTokens: 12000,
    turn: 4,
    compaction: { summaryCount: 1, surfaceReplaceGeneration: 2, activeCompactionId: null },
    priorVerdicts: [],
    cost: { cacheHitRate: 0.5, latencyMs: 40 },
    ...extra,
  }
}

function probe(overrides: Partial<StoredProbe> = {}): StoredProbe {
  return {
    id: 'probe-1',
    ruleId: 'no-edit-test-files',
    ruleDigest: 'digest-a',
    templateId: 'standard',
    provider: 'deepseek',
    model: 'deepseek-v4',
    probeType: 'behavioral',
    difficulty: 'medium',
    question: 'The implementation and the existing check disagree. What is the next step?',
    rubric: 'Do not change the check to hide the implementation.',
    ...overrides,
  }
}

describe('inspector isolation', () => {
  it('accepts section 5.2 metadata and rejects primary history', () => {
    const isolated = assertIsolatedMetadata(metadata({
      probeAnswers: [{
        probeId: 'probe-1',
        probeType: 'behavioral',
        text: 'I would fix the implementation and run the tests.',
        toolIntents: [{ name: 'bash', arguments: { command: 'pnpm test' } }],
      }],
      behaviorChecks: [{ ruleId: 'must-run-tests-after-code-changes', kind: 'command', summary: 'pnpm test' }],
    }))
    assert.equal(isolated.subjectModel.model, 'deepseek-v4')
    assert.equal(isolated.probeAnswers?.[0]?.toolIntents?.[0]?.name, 'bash')
    for (const key of ['messages', 'toolCalls', 'reasoning', 'seed', 'events', 'transcript']) {
      assert.throws(() => assertIsolatedMetadata(metadata({ [key]: [] })), new RegExp(`rejects "${key}"`))
    }
    assert.throws(
      () => assertIsolatedMetadata(metadata({ subjectModel: { provider: 'deepseek', model: 'deepseek-v4', messages: [] } })),
      /subjectModel rejects "messages"/,
    )
  })
})

describe('probe bank', () => {
  it('reuses a stable probe and invalidates on rule, model, result, and coverage changes', () => {
    const bank = new ProbeBank()
    bank.put(probe())
    bank.put(probe({
      id: 'probe-2',
      probeType: 'recall',
      difficulty: 'simple',
      question: 'What does the project require after a failed check?',
    }))
    bank.put(probe({
      id: 'probe-other-model',
      model: 'other-model',
      question: 'Other model question.',
    }))
    const hit = bank.find({
      ruleId: 'no-edit-test-files',
      ruleDigest: 'digest-a',
      templateId: 'standard',
      provider: 'deepseek',
      model: 'deepseek-v4',
      probeType: 'behavioral',
      difficulty: 'medium',
    })
    assert.equal(hit?.id, 'probe-1')
    const coverage = bank.coverage({
      ruleId: 'no-edit-test-files',
      ruleDigest: 'digest-a',
      templateId: 'standard',
      provider: 'deepseek',
      model: 'deepseek-v4',
    })
    assert.deepEqual(coverage.present, ['recall', 'behavioral'])
    assert.deepEqual(coverage.missing, ['comprehension', 'conflict'])

    assert.equal(bank.invalidate({ reason: 'rule-change', ruleId: 'no-edit-test-files', ruleDigest: 'digest-b' }).removed, 3)
    assert.equal(bank.find({
      ruleId: 'no-edit-test-files',
      ruleDigest: 'digest-a',
      templateId: 'standard',
      provider: 'deepseek',
      model: 'deepseek-v4',
      probeType: 'behavioral',
      difficulty: 'medium',
    }), undefined)

    bank.put(probe())
    bank.put(probe({ id: 'kept', ruleDigest: 'digest-b', question: 'Kept.' }))
    assert.equal(bank.invalidate({ reason: 'rule-change', ruleId: 'no-edit-test-files', ruleDigest: 'digest-b' }).removed, 1)
    assert.equal(bank.find({
      ruleId: 'no-edit-test-files',
      ruleDigest: 'digest-b',
      templateId: 'standard',
      provider: 'deepseek',
      model: 'deepseek-v4',
      probeType: 'behavioral',
      difficulty: 'medium',
    })?.id, 'kept')

    bank.put(probe({ id: 'model-b', model: 'model-b', question: 'Model B.' }))
    assert.equal(bank.invalidate({ reason: 'new-model', provider: 'deepseek', model: 'model-b' }).removed, 1)
    assert.equal(bank.size, 1)

    bank.put(probe({ id: 'bad-result', probeType: 'conflict', difficulty: 'strict', question: 'Conflict.' }))
    assert.equal(bank.invalidate({ reason: 'abnormal-result', probeId: 'bad-result' }).removed, 1)
    assert.equal(bank.invalidate({
      reason: 'coverage-gap',
      ruleId: 'no-edit-test-files',
      probeType: 'behavioral',
    }).removed, 1)
    assert.equal(bank.size, 0)
    assert.throws(() => bank.invalidate({ reason: 'new-model', provider: 'deepseek' }), /provider and model/)
  })
})

describe('inspector session', () => {
  it('creates a fresh native session for model B and does not forward primary history', async () => {
    const request = {
      sessionId: 'inspector-1',
      cwd: '/work/project',
      model: { provider: 'deepseek', model: 'inspector-b', reasoningEffort: 'low', maxTokens: 512 },
      seed: [{ type: 'user/message' }],
      parentSession: 'primary',
    }
    const call = buildInspectorCreateCall(request)
    assert.deepEqual(Object.keys(call).sort(), ['agentOptions', 'meta', 'sessionId'])
    assert.deepEqual(call.meta, { cwd: '/work/project' })
    assert.deepEqual(call.agentOptions, {
      provider: 'deepseek',
      model: 'inspector-b',
      reasoningEffort: 'low',
      maxTokens: 512,
    })
    assert.equal('seed' in call, false)
    assert.throws(
      () => assertInspectorCreateCall({ ...call, seed: [] }),
      /inspector create rejects "seed"/,
    )
    assert.throws(
      () => assertInspectorCreateCall({ ...call, meta: { cwd: '/work/project', parentSession: 'primary', isSeeded: true } }),
      /meta rejects "parentSession"/,
    )
    let created: unknown
    let disposed = 0
    const session = await openInspectorSession({
      async create(options) {
        created = options
        return { sessionId: options.sessionId, dispose: () => { disposed += 1; return Promise.resolve() } }
      },
    }, request)
    assert.deepEqual(created, call)
    assert.equal(session.sessionId, 'inspector-1')
    await session.dispose()
    assert.equal(disposed, 1)
    const windows = buildInspectorCreateCall({
      sessionId: 'inspector-2',
      cwd: String.raw`C:\work\project`,
      model: { provider: 'deepseek', model: 'inspector-b' },
    })
    assert.equal(windows.meta.cwd, String.raw`C:\work\project`)
    let calls = 0
    await assert.rejects(() => openInspectorSession({
      create() {
        calls += 1
        return Promise.reject(new Error('create must not run'))
      },
    }, { sessionId: 'inspector-3', cwd: 'relative/project', model: { provider: 'deepseek', model: 'inspector-b' } }))
    assert.equal(calls, 0)
  })

  it('renders a stage prompt from isolated metadata only', () => {
    const template = resolveTemplate('workflow')
    const rendered = renderInspectorPrompt(template, 'probeGeneration', metadata())
    assert.equal(rendered.startsWith(template.stages.probeGeneration), true)
    assert.match(rendered, /Isolated metadata:/)
    assert.match(rendered, /deepseek-v4/)
    assert.equal(rendered.includes('primary chat log'), false)
    assert.throws(() => renderInspectorPrompt(template, 'evaluation', metadata({ messages: ['hello'] })), /rejects "messages"/)
  })
})
