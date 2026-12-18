import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { inspectorCreateOptions } from '../src/session/inspector.ts'
import { probeMeta } from '../src/session/probe.ts'
import { probePrompt, reportPrompt } from '../src/reports/prompts.ts'
import { branchRequest, DetectionError } from '../src/reports/run.ts'
import { LiveDetection } from '../src/reports/live.ts'
import { ReportStore } from '../src/reports/store.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { snapshot } from './helpers.ts'

test('the live adapter leaves directory validation to hidden session metadata', () => {
  const adapter = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')
  const live = readFileSync(new URL('../src/reports/live.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(adapter.slice(adapter.indexOf('cwdFor:'), adapter.indexOf('createAgent: async')), /cwd\.startsWith/)
  assert.equal(live.includes("throw new DetectionError('workspace')"), false)
})

test('inspector and probe share only an absolute parent directory', () => {
  const route = { parentSessionId: 'parent', provider: 'provider', model: 'model', maxTokens: 128 }
  const absolute = ['/repo', 'D:\\项目\\repo', 'C:/repo', '\\\\server\\share\\repo']
  for (const cwd of [...absolute, undefined, '', ' ', '.', 'D:repo', '\\repo', 'relative/path']) {
    const options = { ...route, ...cwd === undefined ? {} : { cwd } }
    const expected = {
      parentSession: 'parent', origin: 'subagent',
      ...cwd !== undefined && absolute.includes(cwd) ? { cwd } : {},
    }
    assert.deepEqual(inspectorCreateOptions({ ...options, sessionId: 'inspector' }).meta, expected)
    assert.deepEqual(probeMeta({ ...options, childSessionId: 'probe', kind: 'latest-started' }), expected)
  }
})

test('a directory-free check uses loaded instructions and keeps context on the answering branch', () => {
  const shot = snapshot({ systemPrompt: 'parent context marker' })
  const request = branchRequest(shot, 'Question?', 128)
  assert.equal(request.system, shot.systemPrompt)
  assert.ok(request.messages.length > 1)
  for (const prompt of [probePrompt({ template: 'standard', difficulty: 'mixed', count: 1, instructions: '' }), reportPrompt({ custom: '', pairs: [] })]) {
    assert.doesNotMatch(prompt, /project instructions are already loaded|parent context marker/i)
    assert.match(prompt, /do not ask for the primary transcript/i)
  }
})

test('missing manual context still has a dedicated error', async () => {
  const live = new LiveDetection(new ReportStore(), () => ({ ...DEFAULT_DETECTION, enabled: true }), () => new Date().toISOString(), Date.now)
  await assert.rejects(live.runManual('parent', undefined), (e: unknown) => e instanceof DetectionError && e.code === 'context')
})
