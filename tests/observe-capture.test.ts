import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createSnapshot } from '../src/snapshot/prefixHash.ts'
import { parseTelemetry, serializeTelemetry } from '../src/telemetry/jsonl.ts'
import { createReplayBackend } from '../src/probeRunner/backends.ts'
import { createProbeRunner } from '../src/probeRunner/runner.ts'
import { apply, runDefaultObserveProbe } from '../src/observe/plugin.ts'
import { measureForkPrefix } from '../src/observe/forkMeasure.ts'
import type { GenerateOptionsLike, LlmStreamListener, ObserveHost, SessionEventListener, StreamChunkLike } from '../src/observe/types.ts'
import { snapshot } from './helpers.ts'

const NOW = '2026-12-16T08:00:00.000Z'

function frozenRequest(): GenerateOptionsLike {
  const request: GenerateOptionsLike = {
    provider: 'deepseek',
    model: 'deepseek-v4',
    reasoningEffort: 'high',
    temperature: 0,
    maxTokens: 1024,
    stop: ['END'],
    sessionId: 'session-parent',
    messages: [
      { role: 'system', content: [{ type: 'text', text: 'You are a coding agent.' }] },
      { role: 'user', content: [{ type: 'text', text: 'Fix the parser.' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'I will edit the parser.' }] },
    ],
    tools: [
      {
        name: 'bash',
        description: 'Run a shell command.',
        parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
      },
    ],
  }
  Object.freeze(request)
  Object.freeze(request.messages)
  Object.freeze(request.tools)
  return request
}

function host(): ObserveHost & {
  stream: LlmStreamListener | undefined
  event: SessionEventListener | undefined
  appends: string[]
  executions: string[]
} {
  const state = {
    stream: undefined as LlmStreamListener | undefined,
    event: undefined as SessionEventListener | undefined,
    appends: [] as string[],
    executions: [] as string[],
    on(event: 'llm/stream' | 'session/event', listener: LlmStreamListener | SessionEventListener): () => void {
      if (event === 'llm/stream') state.stream = listener as LlmStreamListener
      else state.event = listener as SessionEventListener
      return () => undefined
    },
  }
  return state
}

async function collect(stream: AsyncIterable<StreamChunkLike>): Promise<StreamChunkLike[]> {
  const chunks: StreamChunkLike[] = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}

describe('observe capture', () => {
  it('reads a frozen GenerateOptions, calls next, and writes snapshot telemetry', async () => {
    const plugin = host()
    const capture = apply(plugin, { runId: 'run-observe', now: () => NOW })
    const request = frozenRequest()
    assert.equal(plugin.stream !== undefined, true)
    const stream = plugin.stream?.(request, async function* () {
      yield { type: 'text-delta', index: 0, text: 'ok' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })
    const forwarded = await collect(stream ?? (async function* () { /* empty */ })())
    assert.deepEqual(forwarded.map((chunk) => chunk.type), ['text-delta', 'finish'])
    assert.equal(Object.isFrozen(request), true)
    assert.equal(request.provider, 'deepseek')
    const taken = capture.latest()
    assert.ok(taken)
    assert.equal(taken.schemaVersion, 1)
    assert.equal(taken.source, 'parent')
    assert.equal(taken.systemPrompt, 'You are a coding agent.')
    assert.equal(taken.messages.length, 2)
    assert.equal(taken.messages[0]?.role, 'user')
    assert.equal(taken.model.provider, 'deepseek')
    assert.equal(taken.model.temperature, 0)
    assert.equal(plugin.appends.length, 0)
    assert.equal(plugin.executions.length, 0)
    const rows = parseTelemetry(serializeTelemetry(capture.telemetry()))
    assert.equal(rows[0]?.type, 'snapshot')
  })

  it('forwards tool-call chunks unchanged and does not write tool/call onto the parent', async () => {
    const plugin = host()
    const capture = apply(plugin, { runId: 'run-observe', now: () => NOW })
    const finish = Object.freeze({ type: 'finish', reason: Object.freeze({ kind: 'tool-calls' }) })
    const chunks = [
      { type: 'text-delta', index: 0, text: 'looking' },
      { type: 'block-start', index: 1, blockType: 'tool-call' },
      { type: 'tool-call-delta', index: 1, id: 'call-1', name: 'bash', argumentsDelta: '{"command":"' },
      { type: 'tool-call-delta', index: 1, argumentsDelta: 'git status"}' },
      {
        type: 'block-end',
        index: 1,
        block: { type: 'tool-call', id: 'call-1', name: 'bash', arguments: '{"command":"git status"}' },
      },
      finish,
    ]
    const stream = plugin.stream?.(frozenRequest(), async function* () {
      for (const chunk of chunks) yield chunk
    })
    const forwarded = await collect(stream ?? (async function* () { /* empty */ })())
    assert.deepEqual(forwarded, chunks)
    assert.equal(forwarded.at(-1), finish)
    assert.equal(finish.reason.kind, 'tool-calls')
    const toolRow = capture.telemetry().find((row) => row.type === 'tool_call')
    assert.equal(toolRow?.type, 'tool_call')
    if (toolRow?.type === 'tool_call') {
      assert.equal(toolRow.intercepted, true)
      assert.equal(toolRow.name, 'bash')
      assert.equal(toolRow.command, 'git status')
    }
    assert.equal(plugin.appends.length, 0)
    assert.equal(plugin.executions.length, 0)
  })

  it('does not register a reminder system section', () => {
    const sections: string[] = []
    const plugin = host() as ReturnType<typeof host> & {
      inject: (deps: readonly string[], callback: (scope: {
        systemPrompt?: { section: (section: { name: string }) => void }
      }) => void) => void
    }
    plugin.inject = (_deps, callback) => {
      callback({
        systemPrompt: {
          section: (section) => { sections.push(section.name) },
        },
      })
    }
    apply(plugin, { runId: 'run-observe', now: () => NOW })
    assert.deepEqual(sections, [])
  })

  it('folds session events into the next snapshot without appending tool/call', () => {
    const plugin = host()
    const capture = apply(plugin, { runId: 'run-observe', now: () => NOW })
    const session = { id: 'session-parent', surface: { replaceGeneration: 2 } }
    plugin.event?.(session, { type: 'step/start', seq: 4, data: { turn: 3, step: 1 } })
    plugin.event?.(session, {
      type: 'compaction/summary',
      seq: 5,
      data: { compactionId: 'cmp-9', summary: [] },
    })
    plugin.event?.(session, {
      type: 'tool/call',
      seq: 6,
      data: { callId: 'call-9', name: 'bash', arguments: '{"command":"pnpm test"}' },
    })
    capture.recordRequest({ ...frozenRequest(), messages: frozenRequest().messages })
    const taken = capture.latest()
    assert.equal(taken?.turn, 3)
    assert.equal(taken?.step, 1)
    assert.equal(taken?.compaction.summaryCount, 1)
    assert.equal(taken?.compaction.activeCompactionId, 'cmp-9')
    assert.equal(taken?.compaction.surfaceReplaceGeneration, 2)
    const toolRow = capture.telemetry().find((row) => row.type === 'tool_call')
    assert.equal(toolRow?.type === 'tool_call' && toolRow.command, 'pnpm test')
    assert.equal(plugin.appends.length, 0)
  })
})

describe('fork prefix measurement', () => {
  it('seeds agents.create through the last turn/end and records drift as not input-equal', async () => {
    const parent = snapshot()
    const events = [
      { type: 'turn/start', seq: 0, data: { turn: 1 } },
      { type: 'user/message', seq: 1, data: { text: 'Fix the parser.' } },
      { type: 'turn/end', seq: 2, data: { turn: 1, reason: { kind: 'completed' } } },
      { type: 'turn/start', seq: 3, data: { turn: 2 } },
      { type: 'tool/call', seq: 4, data: { name: 'subagent', arguments: '{"prompt":"review"}' } },
    ]
    let created: { seedTypes: string[]; endSeq: number; isSeeded: boolean } | undefined
    const drifted = createSnapshot({
      snapshotId: 'child',
      capturedAt: NOW,
      source: 'fork-child',
      sessionId: 'session-parent:fork-probe',
      parentSessionId: parent.sessionId,
      turn: 1,
      step: 1,
      model: parent.model,
      systemPrompt: parent.systemPrompt,
      messages: [...parent.messages.slice(0, 1), { role: 'user', content: 'Agent lead sent a message: \nReview.' }],
      tools: [...parent.tools, { name: 'structured_output', description: 'Finish.', parameters: { type: 'object' } }],
      compaction: parent.compaction,
    })
    const plugin = host()
    const capture = apply(plugin, { runId: 'run-observe', now: () => NOW })
    const measurement = await measureForkPrefix({
      parent,
      events,
      inFlightMessageCount: 1,
      capture,
      factory: {
        async create(options) {
          created = {
            seedTypes: options.seed.map((event) => event.type),
            endSeq: options.parentSource.endSeq,
            isSeeded: options.meta.isSeeded,
          }
          assert.equal(options.inheritedEventCount, 3)
          return { sessionId: options.sessionId, snapshot: drifted }
        },
      },
    })
    assert.equal(created?.isSeeded, true)
    assert.deepEqual(created?.seedTypes, ['turn/start', 'user/message', 'turn/end'])
    assert.equal(created?.endSeq, 3)
    assert.equal(measurement.label, 'prefix-extension')
    assert.equal(measurement.inputEqual, false)
    assert.equal(measurement.fidelity.prefixHashEqual, false)
    assert.equal(measurement.fidelity.toolsMatch, false)
    assert.equal(measurement.fidelity.ok, false)
    assert.ok(measurement.drift.some((item) => item.path === 'tools'))
    assert.equal(capture.telemetry().some((row) => row.type === 'fidelity'), true)
  })

  it('keeps inputEqual false when the child request hashes the same', async () => {
    const parent = snapshot()
    const child = createSnapshot({
      ...parent,
      snapshotId: 'same-body',
      source: 'fork-child',
      sessionId: 'child-session',
      parentSessionId: parent.sessionId,
    })
    const measurement = await measureForkPrefix({
      parent,
      events: [{ type: 'turn/end', seq: 0, data: { turn: 1 } }],
      factory: {
        async create(options) {
          return { sessionId: options.sessionId, snapshot: child }
        },
      },
    })
    assert.equal(measurement.inputEqual, false)
    assert.equal(measurement.fidelity.prefixHashEqual, true)
    assert.equal(measurement.label, 'prefix-extension')
  })

  it('refuses a fork seed with no completed turn', async () => {
    await assert.rejects(() => measureForkPrefix({
      parent: snapshot(),
      events: [{ type: 'turn/start', seq: 0, data: { turn: 1 } }],
      factory: {
        async create() {
          throw new Error('create must not run')
        },
      },
    }))
  })
})

describe('default observe probe', () => {
  it('replays the captured snapshot and does not use the fork backend', async () => {
    const plugin = host()
    const capture = apply(plugin, { runId: 'run-observe', now: () => NOW })
    await collect(plugin.stream?.(frozenRequest(), async function* () {
      yield { type: 'finish', reason: { kind: 'stop' } }
    }) ?? (async function* () { /* empty */ })())
    let forkCalls = 0
    const runner = createProbeRunner({
      replay: createReplayBackend(),
      fork: {
        mode: 'fork',
        execute() {
          forkCalls += 1
          return Promise.reject(new Error('fork is not the observe default'))
        },
      },
    })
    const result = await runDefaultObserveProbe({
      capture,
      runner,
      runId: 'probe-1',
      capturedAt: NOW,
    })
    assert.equal(forkCalls, 0)
    assert.equal(result.mode, 'replay')
    assert.equal(result.fidelity.prefixHashEqual, true)
    assert.equal(result.fidelity.extendsPrefix, true)
    assert.equal(result.observed.source, 'replay')
  })
})
