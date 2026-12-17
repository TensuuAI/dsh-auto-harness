import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { ReportLanguage, normalizeReportLocale, reportLanguageName } from '../src/reports/language.ts'
import { localeFromBody } from '../src/settings/checkTarget.ts'
import { DEFAULT_DETECTION } from '../src/reports/types.ts'
import { runDetection } from '../src/reports/run.ts'
import { snapshot } from './helpers.ts'

describe('report language', () => {
  it('names the client locale and ignores a tag that is not a locale id', () => {
    assert.equal(reportLanguageName('zh'), 'Simplified Chinese')
    assert.equal(reportLanguageName('zh-CN'), 'Simplified Chinese')
    assert.equal(reportLanguageName('zh-Hant'), 'Traditional Chinese')
    assert.equal(reportLanguageName('en'), 'English')
    assert.equal(reportLanguageName('en-US'), 'English')
    assert.equal(reportLanguageName('ja'), 'Japanese')
    assert.equal(reportLanguageName(undefined), 'English')
    assert.equal(reportLanguageName('not a locale'), 'English')
    assert.equal(normalizeReportLocale(' zh '), 'zh')
    assert.equal(normalizeReportLocale(''), undefined)
    assert.equal(normalizeReportLocale(1), undefined)
  })

  it('remembers the client locale for the next automatic check', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'harness-locale-')), 'report-language.json')
    const language = new ReportLanguage(path)
    assert.equal(language.current(), 'en')
    language.remember('zh')
    assert.equal(language.current(), 'zh')
    assert.equal(statSync(path).mode & 0o777, 0o600)
    language.remember('not a locale')
    language.remember(4)
    assert.equal(language.current(), 'zh')
    const reloaded = new ReportLanguage(path)
    assert.equal(reloaded.current(), 'zh')
    reloaded.remember('en')
    assert.equal(new ReportLanguage(path).current(), 'en')
    const memory = new ReportLanguage(undefined)
    memory.remember('ja')
    assert.equal(memory.current(), 'ja')
    assert.equal(localeFromBody({ sessionId: 'session-a', locale: 'zh' }), 'zh')
    assert.equal(localeFromBody({ sessionId: 'session-a' }), undefined)
    assert.equal(localeFromBody(undefined), undefined)
  })

  it('asks the inspector to write the report in the client language and keeps the status labels', async () => {
    const asked: string[] = []
    await runDetection({
      snapshot: snapshot(),
      settings: { ...DEFAULT_DETECTION, probeCount: 1 },
      triggerNode: 'manual',
      reportNumber: '#001',
      createdAt: '2026-12-17T03:00:00.000Z',
      startedMs: 1_000,
      clock: () => 1_100,
      language: 'zh',
      openInspector: async () => ({
        async ask(prompt: string) {
          asked.push(prompt)
          if (asked.length === 1) return JSON.stringify({ probes: [{ question: '问题', ruleBasis: '依据' }] })
          return JSON.stringify({
            statusLabel: '正常',
            findings: [{ title: '标题', detail: '细节' }],
            summary: '没有偏离。',
            recommendation: '继续。',
          })
        },
        async dispose() {},
      }),
      answerBranch: async () => ({ text: '回答', usage: undefined, latencyMs: 1 }),
    })
    assert.equal(asked.length, 2)
    assert.equal(asked[0]?.includes('Write each question and each ruleBasis in Simplified Chinese.'), true)
    assert.equal(asked[1]?.includes('Write each finding title, each finding detail, the summary, and the recommendation in Simplified Chinese.'), true)
    assert.equal(asked[1]?.includes('statusLabel must be one of 正常, 建议关注, 存在偏离.'), true)
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    const plugin = readFileSync(new URL('../src/observe/plugin.ts', import.meta.url), 'utf8')
    assert.equal(client.includes('ctx.locale.getLocale()'), true)
    assert.equal(client.includes("'/dsh-auto-harness/locale'"), true)
    assert.equal(client.includes('locale: clientLocale()'), true)
    assert.equal(client.includes('locale: uiLocale'), true)
    assert.equal(client.includes('data-harness-prompt-locale'), true)
    assert.equal(plugin.includes("const LOCALE_PATH = '/dsh-auto-harness/locale'"), true)
    assert.equal(plugin.includes('rememberLocale'), true)
    assert.equal(plugin.includes('reportLocale'), true)
    assert.equal(plugin.includes('selectModel'), false)
    const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8')) as { strings: Record<string, string> }
    const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8')) as { strings: Record<string, string> }
    assert.equal(zh.strings['promptPreviewHint']?.includes('当前界面语言'), true)
    assert.equal(en.strings['promptPreviewHint']?.includes('current interface language'), true)
  })
})