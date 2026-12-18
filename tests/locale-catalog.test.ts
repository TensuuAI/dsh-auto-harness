import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const ZH_DESCRIPTION = '自适应 Agent 运行时监督，通过会话分支探针检测指令遵循漂移，动态优化检测策略并主动干预风险。给马具加上自动刹车，让 Harness 逐步走向自动驾驶。From Harness to Autopilot.'
const EN_DESCRIPTION = 'Adaptive agent runtime supervision. Session-branch probes detect instruction-following drift, the detection policy adapts, and risk draws an active intervention. Automatic brakes on the harness, so Harness can move toward autopilot. From Harness to Autopilot.'

function catalog(name: string): { meta: { title?: string, description?: string }, strings: { [key: string]: string } } {
  return JSON.parse(readFileSync(new URL(`../locale/${name}.json`, import.meta.url), 'utf8')) as {
    meta: { title?: string, description?: string }
    strings: { [key: string]: string }
  }
}

describe('locale catalogs', () => {
  it('keeps the plugin descriptions and the same UI keys in Chinese and English', () => {
    const zh = catalog('zh')
    const en = catalog('en')
    assert.equal(zh.meta.title, 'Auto harness')
    assert.equal(en.meta.title, 'Auto harness')
    assert.equal(zh.meta.description, ZH_DESCRIPTION)
    assert.equal(en.meta.description, EN_DESCRIPTION)
    assert.deepEqual(Object.keys(zh.strings).sort(), Object.keys(en.strings).sort())
    assert.equal(zh.strings['check'], '手动检测')
    assert.equal(en.strings['check'], 'Run check now')
    assert.equal(zh.strings['refresh'], '刷新')
    assert.equal(en.strings['empty'], 'This session has no check report yet.')
    assert.equal(zh.strings['empty'], '这个会话还没有检查报告。')
    assert.equal(en.strings['reportTitle'], 'Check report')
    assert.equal(zh.strings['reportTitle'], '检查报告')
    assert.equal(zh.strings['fixedTitle'], '每次都会做的检查')
    assert.equal(en.strings['fixedTitle'], 'Checks that always run')
    assert.equal(zh.strings['detectCompaction'], '上下文被压缩后')
    assert.equal(en.strings['detectCompaction'], 'After the context is compacted')
    assert.equal(zh.strings['detectCompactionHint'], '上下文被压缩后，生成一份检测报告。')
    assert.equal(en.strings['detectCompactionHint'], 'After the context is compacted, generate one detection report.')
    assert.equal(zh.strings['nodeCompaction'], zh.strings['detectCompaction'])
    assert.equal(en.strings['nodeCompaction'], en.strings['detectCompaction'])
    assert.equal(zh.strings['smartBadge'], '可选')
    assert.equal(en.strings['every-turn'], 'After every turn')
    assert.equal(zh.strings['every-turn'], '每一轮对话后')
    assert.equal(zh.strings['healthRisk'], '高风险')
    assert.equal(en.strings['disabled'], 'Disabled')
    assert.equal(zh.strings['disabled'], '已关闭')
    assert.equal(en.strings['placementSessionTab'], 'Top session tab')
    assert.equal(zh.strings['placementSidebar'], '右侧边栏')
    for (const value of [...Object.values(zh.strings), ...Object.values(en.strings)]) {
      assert.equal(value.includes('sk-'), false)
      assert.equal(value.trim().length > 0, true)
    }
  })

  it('registers the sidebar and settings copy from the locale files', () => {
    const zh = catalog('zh')
    const en = catalog('en')
    const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    const marker = 'const LOCALE_STRINGS = '
    const start = client.indexOf(marker)
    assert.equal(start > 0, true)
    const line = client.slice(start + marker.length, client.indexOf('\n', start))
    assert.deepEqual(JSON.parse(line), { zh: zh.strings, en: en.strings })
    assert.equal(client.includes('data-harness-session-check'), true)
    assert.equal(client.includes('data-harness-session-refresh'), true)
    assert.equal(client.includes('data-harness-fixed'), true)
    assert.equal(client.includes("name: 'smart-nodes'"), false)
    assert.equal(client.includes("name: 'smart-strategy'"), false)
    assert.equal(client.includes("ctx.locale.register(NS, {\n          zh: LOCALE_STRINGS.zh,\n          en: LOCALE_STRINGS.en,\n        })"), true)
    assert.equal(client.includes("name: 'conversation.view'"), true)
    assert.equal(client.includes("name: 'sidebar.right.pane.tab'"), true)
    assert.equal(client.includes("name: 'conversation.composer.dock'"), true)
    assert.equal(client.includes('data-harness-dock'), true)
    assert.equal(client.includes('data-harness-dock-card'), true)
    assert.equal(en.strings['badgeIdle'], 'No check yet')
    assert.equal(zh.strings['badgeIdle'], '还没检查')
    assert.equal(client.includes("t('nodeTokens')"), true)
    assert.equal(client.split('function SessionHarnessPanel').length - 1, 1)
    assert.equal((client.match(/h\(SessionHarnessPanel/g) ?? []).length, 2)
    for (const id of ['no-edit-test-files', 'no-auto-git-commit', 'must-run-tests-after-code-changes', 'no-modify-protected-config', 'no-destructive-shell']) {
      assert.equal(client.includes(id), false)
    }
    assert.equal(client.includes('data-harness-report'), true)
    assert.equal(client.includes('data-harness-monitor'), true)
    assert.equal(client.includes('data-harness-history-item'), true)
    assert.equal(client.includes('data-harness-history-icon'), true)
    assert.equal(client.includes('data-harness-history-status'), true)
    assert.equal((client.match(/statusIcon\(/g) ?? []).length, 3)
    assert.equal(client.includes('data-harness-retention-setting'), true)
    assert.equal(client.includes('data-harness-cleanup-days'), true)
    assert.equal(en.strings['cleanupEnabled'], 'Delete old check reports')
    assert.equal(zh.strings['cleanupEnabled'], '删除旧的检查报告')
    assert.equal(en.strings['costCapTitle'], 'Extra non-cached tokens reached the limit')
    assert.equal(zh.strings['costCapTitle'], '额外非缓存 token 已经到上限')
    assert.equal(en.strings['kpiUncached'], 'Extra non-cached tokens')
    assert.equal(zh.strings['kpiUncached'], '额外非缓存 Token 占比')
    assert.equal(en.strings['kpiCache'], 'Cache hit rate')
    assert.equal(zh.strings['kpiCache'], '实际缓存命中率')
    assert.equal(en.strings['kpiCost'], 'Estimated extra cost')
    assert.equal(zh.strings['kpiCost'], '估算额外推理费用')
    const enNotice = en.strings['costCapNotice'] ?? ''
    const zhNotice = zh.strings['costCapNotice'] ?? ''
    assert.equal(enNotice.includes('Automatic size checks are paused'), true)
    assert.equal(enNotice.includes('still run'), true)
    assert.equal(enNotice.includes('raise the limit'), true)
    assert.equal(zhNotice.includes('自动检查先停一下'), true)
    assert.equal(zhNotice.includes('手动检测'), true)
    assert.equal(zhNotice.includes('上限调高'), true)
    assert.equal(client.includes('costCapNotice(t, status, sessionId, reports.length)'), true)
    assert.equal(client.includes('costCapNotice(t, session.status, sessionId,'), true)
    assert.equal(en.strings['sessionTotal']?.includes('{checks}'), true)
    assert.equal(zh.strings['sessionTotal']?.includes('{checks}'), true)
    assert.equal(client.includes('latestUsageMetrics(report)'), true)
    assert.equal(client.includes('hardRuleEvidence'), false)
  })
})
