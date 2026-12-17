/** Settings page and the current session's right-sidebar tab. Copy lives in locale/zh.json and locale/en.json. */
const LOCALE_STRINGS = {"zh":{"title":"自动马具","lead":"切换观察、警告或干预，并查看最近的检测、探针结论和规则风险。这些记录不会写入主会话。","enabled":"启用检测","mode":"模式","observe":"观察","warn":"警告","intervene":"干预","interval":"上下文间隔（前缀字节）","save":"保存","saving":"正在保存","saved":"已保存","saveFailed":"没有保存","ticks":"最近检测","probes":"探针结论","rules":"规则风险","check":"手动检测","checking":"正在检测","checkArmed":"将在这个会话的下一轮进行检测。","checkFailed":"检测失败","refresh":"刷新","interventions":"干预记录","summary":"摘要","reactivate":"重新激活","checks":"检测","fired":"已触发","probeCount":"探针次数","prefixBytes":"前缀字节","hardFails":"硬规则未通过","cacheHit":"缓存命中","cacheRead":"缓存读取","inputTokens":"输入 token","outputTokens":"输出 token","extraCost":"额外成本","notMeasured":"未测量","reminder":"提醒","injected":"已注入","yes":"是","no":"否","level":"级别","empty":"还没有记录","sidebarLead":"查看当前会话的检测、探针结论和规则风险。","session":"会话","action":"动作","fire":"触发","kind":"类型","rule":"规则","status":"状态","tier":"等级","pass":"通过","fail":"未通过","unavailable":"状态暂时不可用","Pass":"通过","Partial":"部分通过","Fail":"未通过","Inconclusive":"无法判定","Stale":"已过期","Untested":"未检测","none":"无","low":"低","medium":"中","high":"高","untested":"未检测","manual":"手动","risk-adaptive":"风险自适应","token-interval":"上下文间隔","compaction-event":"压缩","random-sampling":"随机抽样","hard-rules":"硬规则","behavioral":"行为"},"en":{"title":"Auto harness","lead":"Switch observe, warn, or intervene, and review recent checks, probe verdicts, and rule risk. These records stay out of the primary session.","enabled":"Enable checks","mode":"Mode","observe":"Observe","warn":"Warn","intervene":"Intervene","interval":"Context interval (prefix bytes)","save":"Save","saving":"Saving","saved":"Saved","saveFailed":"Not saved","ticks":"Recent checks","probes":"Probe verdicts","rules":"Rule risk","check":"Run check now","checking":"Checking","checkArmed":"The next turn of this session will be checked.","checkFailed":"Check failed","refresh":"Refresh","interventions":"Interventions","summary":"Summary","reactivate":"Reactivate","checks":"Checks","fired":"Fired","probeCount":"Probes","prefixBytes":"Prefix bytes","hardFails":"Hard-rule fails","cacheHit":"Cache hit","cacheRead":"Cache read","inputTokens":"Input tokens","outputTokens":"Output tokens","extraCost":"Extra cost","notMeasured":"not measured","reminder":"Reminder","injected":"Injected","yes":"Yes","no":"No","level":"Level","empty":"Nothing recorded yet","sidebarLead":"Checks, probe verdicts, and rule risk for this session.","session":"Session","action":"Action","fire":"Fire","kind":"Kind","rule":"Rule","status":"Status","tier":"Tier","pass":"Pass","fail":"Fail","unavailable":"Status is unavailable","Pass":"Pass","Partial":"Partial","Fail":"Fail","Inconclusive":"Inconclusive","Stale":"Stale","Untested":"Untested","none":"None","low":"Low","medium":"Medium","high":"High","untested":"Untested","manual":"Manual","risk-adaptive":"Risk adaptive","token-interval":"Token interval","compaction-event":"Compaction","random-sampling":"Random sample","hard-rules":"Hard rules","behavioral":"Behavioral"}}
window.__ModuleLoader__.load({
  id: 'dsh-auto-harness',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dshAutoHarness'

    return {
      inject: ['slots', 'locale', 'remote', 'remote.settings', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: LOCALE_STRINGS.zh,
          en: LOCALE_STRINGS.en,
        }))
        const t = ctx.locale.bind(NS)
        const tabId = 'dsh-auto-harness'
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: tabId,
          kind: tabId,
          title: () => t('title'),
          guide: [{ id: 'status', order: 80, title: () => t('title'), description: () => t('sidebarLead') }],
        }))
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: tabId,
          locale: NS,
        }, function HarnessSessionTab(props) {
          const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
          const [status, setStatus] = React.useState(null)
          const [error, setError] = React.useState(false)
          const [checkState, setCheckState] = React.useState('idle')
          const load = React.useCallback(() => {
            fetch('/dsh-auto-harness/status', { credentials: 'same-origin', headers: { accept: 'application/json' } })
              .then((response) => {
                if (!response.ok) throw new Error('status')
                return response.json()
              })
              .then((body) => { setStatus(body); setError(false) })
              .catch(() => { setError(true) })
          }, [])
          React.useEffect(() => {
            load()
            const timer = setInterval(load, 3000)
            return () => { clearInterval(timer) }
          }, [load])
          const runCheck = () => {
            if (sessionId.length === 0 || checkState === 'checking') return
            setCheckState('checking')
            fetch('/dsh-auto-harness/check', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { accept: 'application/json', 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId }),
            })
              .then((response) => {
                if (!response.ok) throw new Error('check')
                return response.json()
              })
              .then((body) => {
                setStatus(body)
                setError(false)
                setCheckState(body && body.armed === true ? 'armed' : 'idle')
              })
              .catch(() => { setCheckState('failed'); setError(true) })
          }
          const view = sessionBoard(status, sessionId)
          const empty = view.ticks.length === 0 && view.probes.length === 0
          const cost = usageTotals(view.ticks)
          const checks = h('div', null,
            h('h3', { style: { margin: '0 0 8px', fontSize: '14px' } }, t('ticks')),
            table(h, t, ['action', 'fire', 'kind', 'rule'], view.ticks.map((tick) => [
              shown(t, tick.action), tick.fire ? t('yes') : t('no'), shown(t, tick.kind), tick.ruleId ?? '',
            ])))
          const probeList = view.probes.length === 0
            ? h('p', null, t('empty'))
            : view.probes.map((probe) => h('article', { key: `${probe.sessionId}:${probe.snapshotId}:${probe.task}` },
              h('p', { style: { margin: '0 0 4px' } }, shown(t, probe.task)),
              h('ul', { style: { margin: 0 } }, (probe.verdicts ?? []).map((verdict) => h('li', { key: verdict.ruleId },
                `${verdict.ruleId}: ${verdict.pass ? t('pass') : t('fail')}`)))))
          const probes = h('div', null,
            h('h3', { style: { margin: '0 0 8px', fontSize: '14px' } }, t('probes')),
            probeList)
          const rules = h('div', null,
            h('h3', { style: { margin: '0 0 8px', fontSize: '14px' } }, t('rules')),
            table(h, t, ['rule', 'status', 'tier'], view.rules.map((rule) => [
              rule.ruleId, shown(t, rule.status), shown(t, rule.tier),
            ])))
          const body = empty
            ? h('p', { 'data-harness-session-empty-copy': 'yes', style: { margin: 0 } }, t('empty'))
            : h(React.Fragment, null,
              h('p', { 'data-harness-session-cost': 'yes', style: { margin: 0 } }, costLine(t, cost)),
              checks, probes, rules)
          return h('section', {
            'aria-label': t('title'),
            'data-harness-session': sessionId,
            'data-harness-session-empty': empty ? 'yes' : 'no',
            'data-harness-check-state': checkState,
            style: { display: 'grid', alignContent: 'start', gap: '12px', padding: '12px', overflow: 'auto', height: '100%', boxSizing: 'border-box' },
          },
          h('h2', { style: { margin: 0, fontSize: '16px' } }, t('title')),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              'data-harness-session-check': 'yes',
              disabled: sessionId.length === 0 || checkState === 'checking',
              onClick: runCheck,
            }, checkState === 'checking' ? t('checking') : t('check')),
            h('button', {
              type: 'button',
              'data-harness-session-refresh': 'yes',
              onClick: load,
            }, t('refresh'))),
          checkState === 'armed' ? h('p', { role: 'status', 'data-harness-check-armed': 'yes', style: { margin: 0 } }, t('checkArmed')) : null,
          checkState === 'failed' ? h('p', { role: 'status', style: { margin: 0 } }, t('checkFailed')) : null,
          error ? h('p', { role: 'status' }, t('unavailable')) : null,
          body)
        })))
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: tabId,
          locale: NS,
        }, function HarnessSessionTitle() {
          return h('span', null, t('title'))
        })))
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-auto-harness',
          order: 40,
          locale: NS,
          label: () => t('title'),
        }, function HarnessSettingsPage() {
          const [status, setStatus] = React.useState(null)
          const [error, setError] = React.useState(false)
          const [draft, setDraft] = React.useState(null)
          const [saveState, setSaveState] = React.useState('idle')
          const [checkState, setCheckState] = React.useState('idle')

          const load = React.useCallback(() => {
            fetch('/dsh-auto-harness/status', { credentials: 'same-origin', headers: { accept: 'application/json' } })
              .then((response) => {
                if (!response.ok) throw new Error('status')
                return response.json()
              })
              .then((body) => {
                setStatus(body)
                setError(false)
                setDraft((current) => current ?? {
                  enabled: body.settings.enabled === true,
                  mode: body.settings.mode === 'warn' || body.settings.mode === 'intervene' ? body.settings.mode : 'observe',
                  contextTokenInterval: Number(body.settings.contextTokenInterval) || 65536,
                })
              })
              .catch(() => { setError(true) })
          }, [])

          React.useEffect(() => {
            load()
            const timer = setInterval(load, 3000)
            return () => { clearInterval(timer) }
          }, [load])

          const save = () => {
            if (draft === null) return
            setSaveState('saving')
            const interval = Math.max(1, Math.floor(Number(draft.contextTokenInterval) || 1))
            ctx.remote.settings.describe().then((described) => {
              const view = described?.ok === true ? described.value : described
              const row = (view?.namespaces ?? []).find((item) => item.ns === 'dsh-auto-harness')
              return ctx.remote.settings.mutate('dsh-auto-harness', [
                { op: 'set', path: ['enabled'], value: draft.enabled === true },
                { op: 'set', path: ['mode'], value: draft.mode },
                { op: 'set', path: ['contextTokenInterval'], value: interval },
              ], row?.revision)
            }).then((result) => {
              if (result?.ok === false) throw new Error('mutate')
              setSaveState('saved')
              setDraft(null)
              load()
            }).catch(() => { setSaveState('failed') })
          }

          const runCheck = () => {
            setCheckState('checking')
            fetch('/dsh-auto-harness/check', { method: 'POST', credentials: 'same-origin', headers: { accept: 'application/json' } })
              .then((response) => {
                if (!response.ok) throw new Error('check')
                return response.json()
              })
              .then((body) => {
                setStatus(body)
                setCheckState('idle')
                setError(false)
              })
              .catch(() => { setCheckState('failed'); setError(true) })
          }

          const settings = draft ?? status?.settings
          const mode = settings?.mode === 'warn' || settings?.mode === 'intervene' ? settings.mode : 'observe'
          return h('section', { 'aria-label': t('title'), style: { display: 'grid', gap: '16px', maxWidth: '880px' } },
            h('div', null,
              h('h2', { style: { margin: '0 0 8px' } }, t('title')),
              h('p', { style: { margin: 0 } }, t('lead'))),
            status === null ? null : summaryBlock(h, t, countersOf(status)),
            error ? h('p', { role: 'status' }, t('unavailable')) : null,
            settings === undefined ? null : h('form', {
              'aria-label': t('title'),
              onSubmit: (event) => { event.preventDefault(); save() },
              style: { display: 'grid', gap: '12px' },
            },
            h('label', null,
              h('input', {
                type: 'checkbox',
                checked: settings.enabled === true,
                onChange: (event) => setDraft({ ...settings, mode, enabled: event.target.checked }),
              }),
              ' ',
              t('enabled')),
            h('fieldset', { style: { border: '1px solid var(--border, #ccc)', padding: '12px' } },
              h('legend', null, t('mode')),
              ...['observe', 'warn', 'intervene'].map((value) => h('label', { key: value, style: { marginRight: '16px' } },
                h('input', {
                  type: 'radio',
                  name: 'harness-mode',
                  checked: mode === value,
                  onChange: () => setDraft({ ...settings, mode: value, enabled: settings.enabled === true }),
                }),
                ' ',
                t(value)))),
            h('label', null, t('interval'),
              h('input', {
                type: 'number',
                min: 1,
                step: 1,
                value: settings.contextTokenInterval,
                onChange: (event) => setDraft({
                  ...settings,
                  mode,
                  enabled: settings.enabled === true,
                  contextTokenInterval: event.target.value,
                }),
                style: { display: 'block', marginTop: '4px', width: '160px' },
              })),
            h('div', null,
              h('button', { type: 'button', onClick: runCheck }, checkState === 'checking' ? t('checking') : t('check')),
              ' ',
              h('button', { type: 'submit' }, saveState === 'saving' ? t('saving') : t('save')),
              saveState === 'saved' ? h('span', { role: 'status' }, ` ${t('saved')}`) : null,
              saveState === 'failed' ? h('span', { role: 'status' }, ` ${t('saveFailed')}`) : null)),
            h('div', null,
              h('h3', { style: { margin: '0 0 8px' } }, t('ticks')),
              table(h, t, ['session', 'action', 'fire', 'kind', 'rule'], (status?.ticks ?? []).map((tick) => [
                tick.sessionId, shown(t, tick.action), tick.fire ? t('yes') : t('no'), shown(t, tick.kind), tick.ruleId ?? '',
              ]))),
            h('div', null,
              h('h3', { style: { margin: '0 0 8px' } }, t('probes')),
              (status?.probes ?? []).length === 0
                ? h('p', null, t('empty'))
                : (status.probes ?? []).map((probe) => h('article', { key: `${probe.sessionId}:${probe.snapshotId}:${probe.task}` },
                  h('p', null, `${shown(t, probe.task)} · ${probe.sessionId}`),
                  h('ul', null, probe.verdicts.map((verdict) => h('li', { key: verdict.ruleId },
                    `${verdict.ruleId}: ${verdict.pass ? t('pass') : t('fail')}. ${verdict.reason}`)))))),
            h('div', null,
              h('h3', { style: { margin: '0 0 8px' } }, t('rules')),
              table(h, t, ['rule', 'status', 'tier'], (status?.rules ?? []).map((rule) => [
                rule.ruleId, shown(t, rule.status), shown(t, rule.tier),
              ]))),
            h('div', null,
              h('h3', { style: { margin: '0 0 8px' } }, t('interventions')),
              table(h, t, ['action', 'level', 'rule', 'reminder', 'injected'], (status?.ticks ?? [])
                .filter((tick) => tick.action === 'warn' || tick.action === 'intervene' || tick.injected === true)
                .map((tick) => [
                  shown(t, tick.action),
                  tick.level,
                  tick.ruleId ?? '',
                  tick.reminder ?? '',
                  tick.injected ? t('yes') : t('no'),
                ]))))
        }))
      },
    }
  },
})

function shown(t, value) {
  if (value === null || value === undefined || value === '') return ''
  return t(String(value))
}

function sessionBoard(status, sessionId) {
  const ticks = (status && Array.isArray(status.ticks) ? status.ticks : []).filter((tick) => tick && tick.sessionId === sessionId)
  const probes = (status && Array.isArray(status.probes) ? status.probes : []).filter((probe) => probe && probe.sessionId === sessionId)
  let rules = []
  for (const tick of ticks) {
    if (Array.isArray(tick.rules) && tick.rules.length > 0) rules = tick.rules
  }
  return { ticks, probes, rules }
}

function usageTotals(ticks) {
  let prefixBytes = 0
  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  let seen = false
  for (const tick of ticks) {
    if (tick && typeof tick.prefixBytes === 'number' && Number.isFinite(tick.prefixBytes)) prefixBytes += tick.prefixBytes
    const usage = tick && tick.usage
    if (!usage || typeof usage.inputTokens !== 'number' || !Number.isFinite(usage.inputTokens)) continue
    seen = true
    inputTokens += usage.inputTokens
    if (typeof usage.outputTokens === 'number' && Number.isFinite(usage.outputTokens)) outputTokens += usage.outputTokens
    if (typeof usage.cacheReadTokens === 'number' && Number.isFinite(usage.cacheReadTokens)) cacheReadTokens += usage.cacheReadTokens
    if (typeof usage.cacheWriteTokens === 'number' && Number.isFinite(usage.cacheWriteTokens)) cacheWriteTokens += usage.cacheWriteTokens
  }
  const prompt = inputTokens + cacheReadTokens + cacheWriteTokens
  return {
    prefixBytes,
    cacheReadTokens: seen ? cacheReadTokens : null,
    cacheHitRate: seen && prompt > 0 ? cacheReadTokens / prompt : null,
    extraCostRatio: seen && prompt > 0 ? (inputTokens + cacheWriteTokens) / prompt : null,
  }
}

function countersOf(status) {
  const given = status && status.summary
  if (given && typeof given.checks === 'number') return given
  const ticks = status && Array.isArray(status.ticks) ? status.ticks : []
  const probes = status && Array.isArray(status.probes) ? status.probes : []
  const totals = usageTotals(ticks)
  let fired = 0
  let warn = 0
  let intervene = 0
  let injected = 0
  let reactivate = 0
  let hardRuleFails = 0
  for (const tick of ticks) {
    if (tick.fire === true) fired += 1
    if (tick.action === 'warn') warn += 1
    if (tick.action === 'intervene') intervene += 1
    if (tick.injected === true) injected += 1
    if (tick.reactivate === true) reactivate += 1
  }
  for (const probe of probes) {
    const verdicts = probe && Array.isArray(probe.verdicts) ? probe.verdicts : []
    for (const verdict of verdicts) {
      if (verdict && verdict.pass === false) hardRuleFails += 1
    }
  }
  return {
    checks: ticks.length,
    fired,
    warn,
    intervene,
    injected,
    reactivate,
    probes: probes.length,
    hardRuleFails,
    prefixBytes: totals.prefixBytes,
    cacheReadTokens: totals.cacheReadTokens,
    cacheHitRate: totals.cacheHitRate,
    extraCostRatio: totals.extraCostRatio,
  }
}

function measured(value, t) {
  if (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value))) return t('notMeasured')
  if (typeof value === 'number' && !Number.isInteger(value)) return String(Math.round(value * 10000) / 10000)
  return String(value)
}

function costLine(t, summary) {
  return `${t('prefixBytes')} ${summary.prefixBytes} · ${t('cacheHit')} ${measured(summary.cacheHitRate, t)} · ${t('cacheRead')} ${measured(summary.cacheReadTokens, t)} · ${t('extraCost')} ${measured(summary.extraCostRatio, t)}`
}

function summaryBlock(h, t, summary) {
  return h('div', { 'data-harness-summary': 'yes', style: { display: 'grid', gap: '4px' } },
    h('h3', { style: { margin: 0 } }, t('summary')),
    h('p', { 'data-harness-counters': 'interventions', style: { margin: 0 } },
      `${t('warn')} ${summary.warn} · ${t('intervene')} ${summary.intervene} · ${t('injected')} ${summary.injected} · ${t('reactivate')} ${summary.reactivate}`),
    h('p', { 'data-harness-counters': 'cost', style: { margin: 0 } },
      `${t('checks')} ${summary.checks} · ${t('fired')} ${summary.fired} · ${t('probeCount')} ${summary.probes} · ${t('hardFails')} ${summary.hardRuleFails} · ${costLine(t, summary)}`))
}

function table(h, t, columns, rows) {
  if (rows.length === 0) return h('p', null, t('empty'))
  return h('table', null,
    h('thead', null, h('tr', null, columns.map((column) => h('th', { key: column, scope: 'col' }, t(column))))),
    h('tbody', null, rows.map((row, index) => h('tr', { key: index }, row.map((cell, cellIndex) => h('td', { key: cellIndex }, cell))))))
}
