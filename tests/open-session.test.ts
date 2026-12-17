import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { openProbeFork } from '../src/session/forkHost.ts'
import {
  HARNESS_DESCRIPTOR_VERSION,
  HARNESS_SUBAGENT_PROVIDER,
  appendLiveDescriptor,
  descriptorEventFor,
  descriptorTargets,
  ensureStoredDescriptor,
  harnessDescriptor,
  suffixHasDescriptor,
  type DescriptorEvent,
  type DescriptorStore,
} from '../src/session/descriptor.ts'

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const plugin = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')

describe('open hidden check conversations', () => {
  it('injects the workspace and shows the check and answer labels', () => {
    const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8')) as { strings: Record<string, string> }
    const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8')) as { strings: Record<string, string> }
    assert.equal(zh.strings['openCheck'], '打开检查对话')
    assert.equal(en.strings['openCheck'], 'Open check conversation')
    assert.equal(zh.strings['openAnswer'], '打开回答对话')
    assert.equal(en.strings['openAnswer'], 'Open answer conversation')
    assert.equal(zh.strings['openFailed'], '打不开这个对话')
    assert.equal(en.strings['openFailed'], 'Could not open this conversation')
    assert.equal(zh.strings['openHint'], '调试模式下留下的内部对话。检查对话里是这次的问题和报告，回答对话里是当时的对照回答。')
    assert.equal(en.strings['openHint'], "Internal conversations kept in debug mode. The check conversation has this round's questions and report. An answer conversation has the reply from that point.")
    assert.equal(client.includes("inject: ['slots', 'locale', 'remote', 'remote.settings', 'remote.models', 'sidebarRightTabs', 'sidebarRight', 'uiWorkspace']"), true)
    assert.equal(client.includes("t('openCheck')"), true)
    assert.equal(client.includes("t('openAnswer')"), true)
    assert.equal(client.includes('return count > 1 ? `${base} ${index + 1}` : base'), true)
    assert.equal(client.includes('data-harness-open-check'), true)
    assert.equal(client.includes('data-harness-open-answer'), true)
    assert.equal(client.includes('data-harness-open-error'), true)
    assert.equal(client.includes('data-harness-open-hint'), true)
    assert.equal(client.includes("t('openHint')"), true)
    assert.equal(client.includes('t(\'openFailed\')'), true)
    assert.equal(client.includes('workspace.openSession(sessionId)'), true)
    const applyAt = client.indexOf('apply(ctx)')
    const openAt = client.indexOf('function openConversation(')
    assert.equal(applyAt > 0 && openAt > applyAt, true)
    assert.equal(client.includes("console.error('[dsh-auto-harness] could not open conversation'"), true)
    assert.equal(client.includes('data-harness-open-error-detail'), true)
    assert.equal(client.includes('catch(() => { setOpenError(sessionId) })'), false)
    assert.equal(client.includes('openHidden'), false)
    assert.equal(client.includes('t(\'openSession\')'), false)
    assert.equal(plugin.includes('selectModel'), false)
  })

  it('writes one child descriptor after the forked prefix and does not catalog the parent', async () => {
    const prefix: DescriptorEvent[] = [
      { type: 'user/message', seq: 0 },
      { type: 'subagent/descriptor', seq: 1, data: { version: 1 } },
      { type: 'turn/end', seq: 2 },
    ]
    assert.equal(suffixHasDescriptor(prefix, 3), false)
    const pending = descriptorEventFor(prefix, 3, harnessDescriptor('answer', 2), 50)
    assert.deepEqual(pending, {
      type: 'subagent/descriptor',
      seq: 3,
      time: 50,
      data: {
        version: HARNESS_DESCRIPTOR_VERSION,
        mode: 'one-shot',
        provider: HARNESS_SUBAGENT_PROVIDER,
        label: 'answer 2',
      },
    })
    assert.throws(() => descriptorEventFor([], 2, harnessDescriptor('check'), 1), /forked prefix|cannot continue/)

    const seen: DescriptorEvent[] = [...prefix]
    const appended: DescriptorEvent[] = []
    const probe = await openProbeFork({
      readEvents: async () => prefix,
      forkData: async (_parent, _child, _at, meta) => {
        assert.equal(meta.origin, 'subagent')
        assert.equal('catalog' in meta, false)
        return { forked: true }
      },
      createFromData: async () => ({
        agent: {
          id: 'harness-probe-1',
          followup() {},
          async whenIdle() {},
          cancel() {},
          session: {
            header: { origin: 'subagent', parentSession: 'session-parent' },
            inheritedEventCount: 3,
            snapshotEvents: () => seen,
            append(type, data) {
              const event = { type, seq: seen.length, data }
              appended.push(event)
              seen.push(event)
              return event
            },
            deriveMessages: () => [{ role: 'assistant', content: [{ type: 'text', text: 'branch answer' }] }],
          },
          model: { current: () => ({ provider: 'deepseek', model: 'deepseek-flash' }) },
        },
        async dispose() {},
      }),
      noteInternal() {},
      takeUsage: () => undefined,
    }, {
      parentSessionId: 'session-parent',
      childSessionId: 'harness-probe-1',
      kind: 'latest-completed',
      provider: 'deepseek',
      model: 'deepseek-flash',
      maxTokens: 1024,
      answerIndex: 2,
    })
    assert.equal(appended.length, 1)
    assert.equal(appended[0]?.type, 'subagent/descriptor')
    assert.equal((appended[0]?.seq ?? 0) >= 3, true)
    assert.equal(appended.some((event) => event.type === 'subagent/catalog'), false)
    assert.deepEqual(appended[0]?.data, harnessDescriptor('answer', 2))
    assert.equal(appendLiveDescriptor(probe === undefined ? undefined : {
      inheritedEventCount: 3,
      snapshotEvents: () => seen,
      append() { throw new Error('second write') },
    }, 'answer', 2), 'present')

    const stored: DescriptorEvent[] = [
      { type: 'turn/end', seq: 0 },
      { type: 'turn/end', seq: 1 },
    ]
    const coldWrites: DescriptorEvent[] = []
    const store: DescriptorStore = {
      async open() {
        return {
          inheritedEventCount: 2,
          async read() { return { events: stored } },
          async append(events) {
            coldWrites.push(...events)
            stored.push(...events)
          },
          async flush() {},
          async close() {},
        }
      },
    }
    assert.equal(await ensureStoredDescriptor(store, 'harness-inspector-1', 'check', 1, 9), 'appended')
    assert.equal(await ensureStoredDescriptor(store, 'harness-inspector-1', 'check', 1, 9), 'present')
    assert.deepEqual(coldWrites, [{
      type: 'subagent/descriptor',
      seq: 2,
      time: 9,
      data: harnessDescriptor('check'),
    }])
    assert.equal(coldWrites.some((event) => event.type === 'subagent/catalog'), false)
    assert.deepEqual(descriptorTargets([
      { inspectorSessionId: 'harness-inspector-1', probeSessionIds: ['harness-probe-1', 'harness-probe-2'] },
      { inspectorSessionId: 'session-user', probeSessionIds: ['harness-probe-1'] },
    ]), [
      { sessionId: 'harness-inspector-1', role: 'check', index: 1 },
      { sessionId: 'harness-probe-1', role: 'answer', index: 1 },
      { sessionId: 'harness-probe-2', role: 'answer', index: 2 },
    ])
  })

  it('repairs stored children from the plugin and asks the workspace to open them', () => {
    assert.equal(plugin.includes("host.inject(['llm', 'agents', 'sessions', 'sessionPersistence']"), true)
    assert.equal(plugin.includes("appendLiveDescriptor(descriptorSession(handle.agent.session), 'check')"), true)
    assert.equal(plugin.includes('repairHarnessDescriptors'), true)
    assert.equal(plugin.includes("const PREPARE_PATH = '/dsh-auto-harness/prepare-session'"), true)
    assert.equal(plugin.includes('subagent/catalog'), false)
    assert.equal(client.includes('/dsh-auto-harness/prepare-session'), true)
  })
})
