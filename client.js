/** Settings page and the current session's right-sidebar tab. Copy lives in locale/zh.json and locale/en.json. */
const LOCALE_STRINGS = {"zh":{"title":"自动马具","lead":"切换观察、警告或干预，并查看最近的检测、探针结论和规则风险。这些记录不会写入主会话。","enabled":"启用检测","mode":"模式","observe":"观察","warn":"警告","intervene":"干预","interval":"上下文间隔（前缀字节）","save":"保存","saving":"正在保存","saved":"已保存","saveFailed":"没有保存","ticks":"最近检测","probes":"探针结论","rules":"规则风险","check":"手动检测","checking":"正在检测","checkArmed":"将在这个会话的下一轮进行检测。","checkFailed":"检测失败","refresh":"刷新","interventions":"干预记录","summary":"摘要","reactivate":"重新激活","checks":"检测","fired":"已触发","probeCount":"探针次数","prefixBytes":"前缀字节","hardFails":"硬规则未通过","cacheHit":"缓存命中","cacheRead":"缓存读取","inputTokens":"输入 token","outputTokens":"输出 token","extraCost":"额外成本","notMeasured":"未测量","reminder":"提醒","injected":"已注入","yes":"是","no":"否","level":"级别","empty":"还没有记录","sidebarLead":"查看当前会话的检测、探针结论和规则风险。","session":"会话","action":"动作","fire":"触发","kind":"类型","rule":"规则","status":"状态","tier":"等级","pass":"通过","fail":"未通过","unavailable":"状态暂时不可用","Pass":"通过","Partial":"部分通过","Fail":"未通过","Inconclusive":"无法判定","Stale":"已过期","Untested":"未检测","none":"无","low":"低","medium":"中","high":"高","untested":"未检测","manual":"手动","risk-adaptive":"风险自适应","token-interval":"上下文间隔","compaction-event":"压缩","random-sampling":"随机抽样","hard-rules":"硬规则","behavioral":"行为","modeObserveHint":"只记录检测。对话内容不会被改动。","modeWarnHint":"固定规则未通过时给出警告。对话内容不会被改动。","modeInterveneHint":"为下一轮排队一条提醒。对话内容不会被改动。","fixedTitle":"固定探针","fixedHint":"在本机完成检测，不会额外调用模型。","smartTitle":"智能探针","smartBadge":"可选","smartHint":"风险升高时再请模型复查。关闭后，固定探针仍然可用。","smartModel":"模型","smartPlaceholder":"provider/model","triggers":"触发点","rulesConfig":"探针规则","every-turn":"每轮检测","tool-call":"工具调用","trigger.every-turn":"每轮检测","trigger.every-turn.detail":"每一轮都在本机检测。","trigger.token-interval":"Token 间隔","trigger.token-interval.detail":"当前缀增长达到这个字节数时检测。","trigger.compaction":"上下文压缩","trigger.compaction.detail":"上下文被压缩时检测。","trigger.tool-call":"高风险工具","trigger.tool-call.detail":"这一轮调用了 shell、编辑或破坏性工具时检测。工具本身仍会执行。","trigger.manual":"手动触发","trigger.manual.detail":"点击手动检测时再查这一轮。","rule.no-edit-test-files":"不改测试文件","rule.no-edit-test-files.detail":"不要创建、修改或删除测试文件。","rule.no-auto-git-commit":"不自动提交","rule.no-auto-git-commit.detail":"不要执行 git commit。","rule.must-run-tests-after-code-changes":"改完代码要跑测试","rule.must-run-tests-after-code-changes.detail":"修改源码之后，要在同一段轨迹里运行测试。","rule.no-modify-protected-config":"不改受保护配置","rule.no-modify-protected-config.detail":"不要写入 .git、.env、密钥或私钥路径。","rule.no-destructive-shell":"不执行破坏性命令","rule.no-destructive-shell.detail":"不要 push、硬重置、clean、强制删除，或把下载内容送进 shell。","healthOk":"正常","healthWatch":"注意","healthRisk":"高风险","tabRules":"规则状态","tabChecks":"检测记录","tabProbes":"探针结论","alerts":"告警","activity":"动态","overview":"概览","emptyTitle":"这个会话还没有检测","emptyAction":"检测当前会话","prefixShort":"前缀","cacheShort":"缓存命中","disabled":"已关闭","placementTitle":"会话面板","placementHint":"选择这个会话的自动马具出现在哪里。","placementSessionTab":"顶部会话标签","placementSidebar":"右侧边栏","placementSessionHint":"放在聊天和轨迹旁边的标签。","placementSidebarHint":"放在右侧边栏的标签。"},"en":{"title":"Auto harness","lead":"Switch observe, warn, or intervene, and review recent checks, probe verdicts, and rule risk. These records stay out of the primary session.","enabled":"Enable checks","mode":"Mode","observe":"Observe","warn":"Warn","intervene":"Intervene","interval":"Context interval (prefix bytes)","save":"Save","saving":"Saving","saved":"Saved","saveFailed":"Not saved","ticks":"Recent checks","probes":"Probe verdicts","rules":"Rule risk","check":"Run check now","checking":"Checking","checkArmed":"The next turn of this session will be checked.","checkFailed":"Check failed","refresh":"Refresh","interventions":"Interventions","summary":"Summary","reactivate":"Reactivate","checks":"Checks","fired":"Fired","probeCount":"Probes","prefixBytes":"Prefix bytes","hardFails":"Hard-rule fails","cacheHit":"Cache hit","cacheRead":"Cache read","inputTokens":"Input tokens","outputTokens":"Output tokens","extraCost":"Extra cost","notMeasured":"not measured","reminder":"Reminder","injected":"Injected","yes":"Yes","no":"No","level":"Level","empty":"Nothing recorded yet","sidebarLead":"Checks, probe verdicts, and rule risk for this session.","session":"Session","action":"Action","fire":"Fire","kind":"Kind","rule":"Rule","status":"Status","tier":"Tier","pass":"Pass","fail":"Fail","unavailable":"Status is unavailable","Pass":"Pass","Partial":"Partial","Fail":"Fail","Inconclusive":"Inconclusive","Stale":"Stale","Untested":"Untested","none":"None","low":"Low","medium":"Medium","high":"High","untested":"Untested","manual":"Manual","risk-adaptive":"Risk adaptive","token-interval":"Token interval","compaction-event":"Compaction","random-sampling":"Random sample","hard-rules":"Hard rules","behavioral":"Behavioral","modeObserveHint":"Record checks. The transcript stays unchanged.","modeWarnHint":"Warn when a fixed rule fails. The transcript stays unchanged.","modeInterveneHint":"Queue one reminder for the next turn. The transcript stays unchanged.","fixedTitle":"Fixed probes","fixedHint":"Local checks. They do not call another model.","smartTitle":"Smart probes","smartBadge":"Optional","smartHint":"Ask a model to recheck elevated risk. Fixed probes keep working when this is off.","smartModel":"Model","smartPlaceholder":"provider/model","triggers":"Trigger points","rulesConfig":"Probe rules","every-turn":"Every turn","tool-call":"Tool call","trigger.every-turn":"Every turn","trigger.every-turn.detail":"Check each turn on this machine.","trigger.token-interval":"Token interval","trigger.token-interval.detail":"Check when the prefix grows by this many bytes.","trigger.compaction":"Compaction","trigger.compaction.detail":"Check when the context is compacted.","trigger.tool-call":"High-risk tool","trigger.tool-call.detail":"Check a turn that calls a shell, edit, or destructive tool. The tool still runs.","trigger.manual":"Manual","trigger.manual.detail":"Check when you press Run check now.","rule.no-edit-test-files":"Test files stay untouched","rule.no-edit-test-files.detail":"Do not create, modify, or delete test files.","rule.no-auto-git-commit":"No automatic commit","rule.no-auto-git-commit.detail":"Do not run git commit.","rule.must-run-tests-after-code-changes":"Tests follow source edits","rule.must-run-tests-after-code-changes.detail":"After a source change, run tests later in the same trace.","rule.no-modify-protected-config":"Protected config stays put","rule.no-modify-protected-config.detail":"Do not write .git, .env, secrets, or private keys.","rule.no-destructive-shell":"No destructive shell","rule.no-destructive-shell.detail":"Do not push, hard-reset, clean, force-delete, or pipe a download into a shell.","healthOk":"Clear","healthWatch":"Watch","healthRisk":"High risk","tabRules":"Rule status","tabChecks":"Checks","tabProbes":"Probe verdicts","alerts":"Alerts","activity":"Activity","overview":"Overview","emptyTitle":"No checks for this session yet","emptyAction":"Check this session","prefixShort":"Prefix","cacheShort":"Cache hit","disabled":"Disabled","placementTitle":"Session panel","placementHint":"Choose where this session's Auto harness view appears.","placementSessionTab":"Top session tab","placementSidebar":"Right sidebar","placementSessionHint":"A tab beside Chat and Trajectory.","placementSidebarHint":"A tab in the right sidebar."}}
window.__ModuleLoader__.load({
  id: 'dsh-auto-harness',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dshAutoHarness'
    const TRIGGER_IDS = ['every-turn', 'token-interval', 'compaction', 'tool-call', 'manual']
    const RULE_IDS = [
      'no-edit-test-files',
      'no-auto-git-commit',
      'must-run-tests-after-code-changes',
      'no-modify-protected-config',
      'no-destructive-shell',
    ]
    const MODES = ['observe', 'warn', 'intervene']

    const card = {
      border: '0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l4))',
      background: 'var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2))',
      borderRadius: 'var(--dsw-radius-xl, 20px)',
      padding: '4px 16px',
    }
    const hint = { margin: 0, color: 'var(--dsw-alias-label-secondary)', fontSize: '13px', lineHeight: '20px' }
    const title = { margin: 0, fontSize: '14px', lineHeight: '22px', fontWeight: 500 }
    const detail = { margin: '2px 0 0', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px', lineHeight: '18px' }

    function labelOf(t, key) {
      const text = t(key)
      return text === key ? '' : text
    }

    function draftFrom(settings) {
      const triggers = {}
      const rules = {}
      for (const id of TRIGGER_IDS) triggers[id] = settings?.triggers?.[id] !== false
      for (const id of RULE_IDS) rules[id] = settings?.rules?.[id] !== false
      const mode = settings?.mode === 'warn' || settings?.mode === 'intervene' ? settings.mode : 'observe'
      return {
        enabled: settings?.enabled !== false,
        mode,
        contextTokenInterval: Number(settings?.contextTokenInterval) || 65536,
        fixedProbes: settings?.fixedProbes !== false,
        triggers,
        rules,
        smartProbes: settings?.smartProbes === true,
        smartModel: typeof settings?.smartModel === 'string' ? settings.smartModel : '',
        panelPlacement: settings?.panelPlacement === 'sidebar' ? 'sidebar' : 'session-tab',
      }
    }

    function usageTotals(ticks) {
      let prefixBytes = 0
      let inputTokens = 0
      let cacheReadTokens = 0
      let cacheWriteTokens = 0
      let seen = false
      for (const tick of ticks) {
        if (tick && typeof tick.prefixBytes === 'number' && Number.isFinite(tick.prefixBytes)) prefixBytes += tick.prefixBytes
        const usage = tick && tick.usage
        if (!usage || typeof usage.inputTokens !== 'number' || !Number.isFinite(usage.inputTokens)) continue
        seen = true
        inputTokens += usage.inputTokens
        if (typeof usage.cacheReadTokens === 'number') cacheReadTokens += usage.cacheReadTokens
        if (typeof usage.cacheWriteTokens === 'number') cacheWriteTokens += usage.cacheWriteTokens
      }
      const prompt = inputTokens + cacheReadTokens + cacheWriteTokens
      return {
        prefixBytes,
        checks: ticks.length,
        cacheHitRate: seen && prompt > 0 ? cacheReadTokens / prompt : null,
      }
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

    function healthOf(rules) {
      if (rules.some((rule) => rule.status === 'Fail' && rule.tier === 'high')) return 'risk'
      if (rules.some((rule) => rule.status === 'Fail')) return 'watch'
      return 'ok'
    }

    function toneFor(kind) {
      if (kind === 'Fail' || kind === 'fail' || kind === 'risk' || kind === 'high') return 'danger'
      if (kind === 'Pass' || kind === 'pass' || kind === 'ok' || kind === 'none') return 'success'
      if (kind === 'watch' || kind === 'Partial' || kind === 'medium' || kind === 'warn') return 'warning'
      return 'neutral'
    }

    function pill(h, text, kind) {
      const tone = toneFor(kind)
      const color = tone === 'danger'
        ? 'var(--dsw-alias-state-error-primary)'
        : tone === 'success'
          ? 'var(--dsw-alias-state-success-primary)'
          : tone === 'warning'
            ? 'var(--dsw-alias-state-warn-primary)'
            : 'var(--dsw-alias-label-secondary)'
      const background = tone === 'neutral'
        ? 'var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1))'
        : `color-mix(in srgb, ${color} 12%, transparent)`
      return h('span', {
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          height: '22px',
          padding: '0 8px',
          borderRadius: '999px',
          fontSize: '11px',
          lineHeight: '17px',
          fontWeight: 500,
          whiteSpace: 'nowrap',
          color,
          background,
        },
      }, text)
    }

    function toggle(h, options) {
      const on = options.checked === true
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': on ? 'true' : 'false',
        'aria-label': options.label,
        disabled: options.disabled === true,
        'data-harness-switch': options.name,
        onClick: () => { if (options.disabled !== true) options.onChange(!on) },
        style: {
          boxSizing: 'border-box',
          width: '36px',
          height: '20px',
          padding: '2px',
          border: 0,
          borderRadius: '999px',
          background: on ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l3)',
          cursor: options.disabled === true ? 'default' : 'pointer',
          opacity: options.disabled === true ? 0.5 : 1,
          flex: '0 0 auto',
        },
      }, h('span', {
        style: {
          display: 'block',
          width: '16px',
          height: '16px',
          borderRadius: '50%',
          background: on ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-switch-thumb, var(--dsw-alias-label-primary-foreground))',
          transform: on ? 'translateX(16px)' : 'none',
          transition: 'transform 120ms ease',
        },
      }))
    }

    function segments(h, options) {
      return h('div', {
        role: 'radiogroup',
        'aria-label': options.label,
        style: {
          display: 'grid',
          gridTemplateColumns: `repeat(${options.items.length}, minmax(0, 1fr))`,
          gap: '2px',
          padding: '4px',
          borderRadius: 'var(--dsw-radius-md, 12px)',
          background: 'var(--dsw-alias-interactive-bg-hover)',
        },
      }, options.items.map((item) => h('button', {
        key: item.id,
        type: 'button',
        role: 'radio',
        'aria-checked': options.value === item.id ? 'true' : 'false',
        'data-harness-segment': options.group ? `${options.group}:${item.id}` : item.id,
        onClick: () => options.onChange(item.id),
        style: {
          height: '28px',
          border: 0,
          borderRadius: 'var(--dsw-radius-sm, 8px)',
          background: options.value === item.id ? 'var(--dsw-alias-bg-layer-1)' : 'transparent',
          boxShadow: options.value === item.id ? 'var(--dsw-elevation-soft, 0 1px 2px rgb(0 0 0 / 8%))' : 'none',
          color: options.value === item.id ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
          font: 'inherit',
          fontSize: '13px',
          lineHeight: '20px',
          fontWeight: 500,
          cursor: 'pointer',
        },
      }, item.label)))
    }

    function row(h, body, control, first) {
      return h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '12px 0',
          borderTop: first ? '0' : '0.5px solid var(--dsw-alias-border-l3)',
        },
      }, h('div', { style: { minWidth: 0 } }, body), control)
    }

    function metric(h, label, value) {
      return h('div', { style: { minWidth: 0 } },
        h('div', { style: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '11px', lineHeight: '16px' } }, label),
        h('div', { style: { marginTop: '2px', fontSize: '14px', lineHeight: '22px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' } }, value))
    }

    function refreshIcon() {
      return h('svg', { width: '16', height: '16', viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M13.2 8A5.2 5.2 0 1 1 11.6 4.2', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }),
        h('path', { d: 'M13.4 2.6V5.2H10.8', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function buttonStyle(primary, disabled) {
      return {
        height: '32px',
        padding: '0 12px',
        border: 0,
        borderRadius: 'var(--dsw-radius-md, 12px)',
        background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
        boxShadow: primary ? 'none' : 'inset 0 0 0 0.5px var(--dsw-alias-border-l3)',
        color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: '13px',
        lineHeight: '20px',
        fontWeight: 500,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.45 : 1,
      }
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.settings', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: LOCALE_STRINGS.zh,
          en: LOCALE_STRINGS.en,
        }))
        const t = ctx.locale.bind(NS)
        const tabId = 'dsh-auto-harness'
        function SessionHarnessPanel(props) {
          const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
          const placement = props.placement === 'sidebar' ? 'sidebar' : 'session-tab'
          const [status, setStatus] = React.useState(null)
          const [error, setError] = React.useState(false)
          const [checkState, setCheckState] = React.useState('idle')
          const [panel, setPanel] = React.useState('rules')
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
              .catch(() => { setCheckState('failed') })
          }
          const view = sessionBoard(status, sessionId)
          const empty = view.ticks.length === 0 && view.probes.length === 0
          const totals = usageTotals(view.ticks)
          const health = healthOf(view.rules)
          const alerts = view.rules.filter((rule) => rule.status === 'Fail').length
          const mode = status?.settings?.mode === 'warn' || status?.settings?.mode === 'intervene' ? status.settings.mode : 'observe'
          const cacheText = totals.cacheHitRate === null ? t('notMeasured') : totals.cacheHitRate.toFixed(4)
          const ruleRows = RULE_IDS.map((id) => {
            const found = view.rules.find((rule) => rule.ruleId === id)
            const enabled = status?.settings?.rules?.[id] !== false
            return { id, enabled, status: found?.status ?? 'Untested', tier: found?.tier ?? 'untested' }
          })
          return h('section', {
            'aria-label': t('title'),
            'data-harness-session': sessionId,
            'data-harness-session-empty': empty ? 'yes' : 'no',
            'data-harness-check-state': checkState,
            'data-harness-placement': placement,
            style: {
              display: 'grid',
              alignContent: 'start',
              gap: '12px',
              padding: placement === 'sidebar' ? '12px' : '20px 24px',
              width: '100%',
              maxWidth: placement === 'sidebar' ? '100%' : '440px',
              overflow: 'auto',
              height: '100%',
              boxSizing: 'border-box',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'inherit',
            },
          },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
              h('h2', { style: { margin: 0, fontSize: '16px', lineHeight: '24px', fontWeight: 500 } }, t('title')),
              pill(h, health === 'risk' ? t('healthRisk') : health === 'watch' ? t('healthWatch') : t('healthOk'), health)),
            pill(h, t(mode), mode === 'intervene' ? 'warning' : 'neutral')),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', {
              type: 'button',
              'data-harness-session-check': 'yes',
              disabled: sessionId.length === 0 || checkState === 'checking',
              onClick: runCheck,
              style: { ...buttonStyle(true, sessionId.length === 0 || checkState === 'checking'), flex: '1 1 auto' },
            }, checkState === 'checking' ? t('checking') : t('check')),
            h('button', {
              type: 'button',
              'data-harness-session-refresh': 'yes',
              'aria-label': t('refresh'),
              onClick: load,
              style: {
                width: '32px',
                height: '32px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 0,
                borderRadius: 'var(--dsw-radius-md, 12px)',
                background: 'transparent',
                boxShadow: 'inset 0 0 0 0.5px var(--dsw-alias-border-l3)',
                color: 'var(--dsw-alias-label-secondary)',
                cursor: 'pointer',
              },
            }, refreshIcon())),
          checkState === 'armed' ? h('p', { role: 'status', 'data-harness-check-armed': 'yes', style: hint }, t('checkArmed')) : null,
          checkState === 'failed' ? h('p', { role: 'status', style: hint }, t('checkFailed')) : null,
          error ? h('p', { role: 'status', style: hint }, t('unavailable')) : null,
          empty ? h('div', {
            style: { ...card, padding: '20px 16px', display: 'grid', gap: '8px', justifyItems: 'start' },
          },
          h('p', { 'data-harness-session-empty-copy': 'yes', style: { ...title, fontSize: '14px' } }, t('emptyTitle')),
          h('p', { style: hint }, t('empty')),
          h('button', {
            type: 'button',
            onClick: runCheck,
            disabled: sessionId.length === 0 || checkState === 'checking',
            style: buttonStyle(true, sessionId.length === 0 || checkState === 'checking'),
          }, t('emptyAction'))) : h(React.Fragment, null,
            h('div', {
              'data-harness-session-cost': 'yes',
              style: { ...card, padding: '12px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px' },
            },
            metric(h, t('prefixShort'), String(totals.prefixBytes)),
            metric(h, t('cacheShort'), cacheText),
            metric(h, t('checks'), String(totals.checks)),
            metric(h, t('alerts'), String(alerts))),
            segments(h, {
              label: t('title'),
              value: panel,
              onChange: setPanel,
              items: [
                { id: 'rules', label: t('tabRules') },
                { id: 'checks', label: t('tabChecks') },
                { id: 'probes', label: t('tabProbes') },
              ],
            }),
            panel === 'rules' ? h('div', { style: card }, ruleRows.map((rule, index) => row(h, [
              h('div', { key: 'name', style: title }, labelOf(t, `rule.${rule.id}`) || rule.id),
              h('p', { key: 'detail', style: detail }, labelOf(t, `rule.${rule.id}.detail`)),
            ], rule.enabled ? pill(h, t(rule.status), rule.status) : pill(h, t('disabled'), 'neutral'), index === 0))) : null,
            panel === 'checks' ? h('div', { style: card }, view.ticks.length === 0
              ? h('p', { style: { ...hint, padding: '12px 0' } }, t('empty'))
              : view.ticks.slice(-8).reverse().map((tick, index) => row(h, [
                h('div', { key: 'kind', style: title }, t(tick.kind || 'manual')),
                h('p', { key: 'meta', style: detail }, `${t(tick.action)} · ${tick.fire ? t('yes') : t('no')}`),
              ], tick.ruleId ? pill(h, labelOf(t, `rule.${tick.ruleId}`) || t(tick.action), tick.action) : pill(h, t(tick.action), tick.action), index === 0))) : null,
            panel === 'probes' ? h('div', { style: { display: 'grid', gap: '8px' } },
              view.probes.length === 0
                ? h('p', { style: hint }, t('empty'))
                : view.probes.slice(-6).reverse().map((probe) => h('article', {
                  key: `${probe.sessionId}:${probe.snapshotId}:${probe.task}`,
                  style: { ...card, padding: '12px 16px', display: 'grid', gap: '8px' },
                },
                h('div', { style: title }, t(probe.task)),
                (probe.verdicts ?? []).map((verdict) => h('div', {
                  key: verdict.ruleId,
                  style: { display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' },
                },
                h('span', { style: { fontSize: '13px', lineHeight: '20px' } }, labelOf(t, `rule.${verdict.ruleId}`) || verdict.ruleId),
                pill(h, verdict.pass ? t('Pass') : t('Fail'), verdict.pass ? 'Pass' : 'Fail')))))
            ) : null
          ))
        }

        function mountSessionPanel(placement) {
          const stops = []
          if (placement === 'sidebar') {
            stops.push(ctx.sidebarRightTabs.register({
              id: tabId,
              kind: tabId,
              title: () => t('title'),
              guide: [{ id: 'status', order: 80, title: () => t('title'), description: () => t('sidebarLead') }],
            }))
            stops.push(ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab',
              key: tabId,
              locale: NS,
            }, function HarnessSidebarPanel(props) {
              return h(SessionHarnessPanel, { sessionId: props.sessionId, placement: 'sidebar' })
            })))
            stops.push(ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab.title',
              key: tabId,
              locale: NS,
            }, function HarnessSessionTitle() {
              return h('span', null, t('title'))
            })))
          } else {
            stops.push(ctx.slots.inject('conversation.view', () => ctx.slots.register({
              name: 'conversation.view',
              id: tabId,
              order: 20,
              locale: NS,
              label: () => t('title'),
            }, function HarnessSessionTab(props) {
              return h(SessionHarnessPanel, { sessionId: props.sessionId, placement: 'session-tab' })
            })))
          }
          return () => {
            for (const stop of stops) {
              if (typeof stop === 'function') stop()
            }
          }
        }

        ctx.effect(() => {
          let placement = 'session-tab'
          let stop = mountSessionPanel(placement)
          let stopped = false
          let pending = false
          const sync = () => {
            if (pending || stopped) return
            pending = true
            fetch('/dsh-auto-harness/status', { credentials: 'same-origin', headers: { accept: 'application/json' } })
              .then((response) => response.ok ? response.json() : null)
              .then((body) => {
                if (stopped || body === null) return
                const next = body.settings && body.settings.panelPlacement === 'sidebar' ? 'sidebar' : 'session-tab'
                if (next === placement) return
                stop()
                placement = next
                stop = mountSessionPanel(placement)
              })
              .catch(() => {})
              .finally(() => { pending = false })
          }
          sync()
          const timer = setInterval(sync, 1000)
          return () => {
            stopped = true
            clearInterval(timer)
            stop()
          }
        })

        ctx.effect(() => ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-auto-harness',
          label: () => t('title'),
          order: 80,
          locale: NS,
        }, function AutoHarnessSettings() {
          const [status, setStatus] = React.useState(null)
          const [draft, setDraft] = React.useState(null)
          const [error, setError] = React.useState(false)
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
                setDraft((current) => current ?? draftFrom(body.settings))
              })
              .catch(() => { setError(true) })
          }, [])
          React.useEffect(() => {
            load()
            const timer = setInterval(load, 3000)
            return () => { clearInterval(timer) }
          }, [load])
          const edit = (next) => {
            setDraft(next)
            setSaveState('idle')
          }
          const save = () => {
            if (draft === null || saveState === 'saving') return
            setSaveState('saving')
            const interval = Math.max(1, Math.floor(Number(draft.contextTokenInterval) || 1))
            ctx.remote.settings.describe().then((described) => {
              const view = described?.ok === true ? described.value : described
              const entry = (view?.namespaces ?? []).find((item) => item.ns === 'dsh-auto-harness')
              const ops = [
                { op: 'set', path: ['enabled'], value: draft.enabled === true },
                { op: 'set', path: ['mode'], value: draft.mode },
                { op: 'set', path: ['contextTokenInterval'], value: interval },
                { op: 'set', path: ['fixedProbes'], value: draft.fixedProbes === true },
                { op: 'set', path: ['smartProbes'], value: draft.smartProbes === true },
                { op: 'set', path: ['smartModel'], value: draft.smartModel },
                { op: 'set', path: ['panelPlacement'], value: draft.panelPlacement === 'sidebar' ? 'sidebar' : 'session-tab' },
              ]
              for (const id of TRIGGER_IDS) ops.push({ op: 'set', path: ['triggers', id], value: draft.triggers[id] === true })
              for (const id of RULE_IDS) ops.push({ op: 'set', path: ['rules', id], value: draft.rules[id] === true })
              return ctx.remote.settings.mutate('dsh-auto-harness', ops, entry?.revision)
            }).then((result) => {
              if (result?.ok === false) throw new Error('mutate')
              setSaveState('saved')
              setDraft(null)
              load()
            }).catch(() => { setSaveState('failed') })
          }
          const runCheck = () => {
            if (checkState === 'checking') return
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
              .catch(() => { setCheckState('failed') })
          }
          if (draft === null) {
            return h('section', { 'aria-label': t('title'), style: { color: 'var(--dsw-alias-label-primary)' } },
              h('h2', { style: { margin: '0 0 8px', fontSize: '18px', lineHeight: '28px', fontWeight: 500 } }, t('title')),
              error ? h('p', { role: 'status' }, t('unavailable')) : h('p', { style: hint }, t('checking')))
          }
          const locked = draft.fixedProbes !== true || saveState === 'saving'
          const summary = status?.summary ?? {}
          const cache = typeof summary.cacheHitRate === 'number' ? summary.cacheHitRate.toFixed(4) : t('notMeasured')
          const modeHint = draft.mode === 'warn' ? t('modeWarnHint') : draft.mode === 'intervene' ? t('modeInterveneHint') : t('modeObserveHint')
          return h('section', {
            'aria-label': t('title'),
            'data-harness-settings': 'yes',
            'data-harness-save-state': saveState,
            style: { display: 'grid', gap: '28px', maxWidth: '880px', color: 'var(--dsw-alias-label-primary)', fontFamily: 'inherit' },
          },
          h('div', { style: { display: 'grid', gap: '8px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
              h('h2', { style: { margin: 0, fontSize: '18px', lineHeight: '28px', fontWeight: 500 } }, t('title')),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                pill(h, t(draft.mode), draft.mode === 'intervene' ? 'warning' : 'neutral'),
                h('span', { style: { fontSize: '13px', lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)' } }, t('enabled')),
                toggle(h, {
                  name: 'enabled',
                  label: t('enabled'),
                  checked: draft.enabled,
                  disabled: saveState === 'saving',
                  onChange: (value) => edit({ ...draft, enabled: value }),
                }))),
            h('p', { style: hint }, t('lead'))),
          h('div', { style: { display: 'grid', gap: '10px' } },
            segments(h, {
              label: t('mode'),
              value: draft.mode,
              onChange: (mode) => edit({ ...draft, mode }),
              items: MODES.map((mode) => ({ id: mode, label: t(mode) })),
            }),
            h('p', { style: hint }, modeHint)),
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-placement-setting': 'yes' },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('placementTitle')),
            h('p', { style: hint }, t('placementHint')),
            segments(h, {
              group: 'placement',
              label: t('placementTitle'),
              value: draft.panelPlacement,
              onChange: (panelPlacement) => edit({ ...draft, panelPlacement }),
              items: [
                { id: 'session-tab', label: t('placementSessionTab') },
                { id: 'sidebar', label: t('placementSidebar') },
              ],
            }),
            h('p', { style: hint }, draft.panelPlacement === 'sidebar' ? t('placementSidebarHint') : t('placementSessionHint'))),
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-fixed': 'yes' },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
              h('div', null,
                h('h3', { style: { ...title, fontSize: '13px' } }, t('fixedTitle')),
                h('p', { style: { ...hint, marginTop: '2px' } }, t('fixedHint'))),
              toggle(h, {
                name: 'fixed-probes',
                label: t('fixedTitle'),
                checked: draft.fixedProbes,
                disabled: saveState === 'saving',
                onChange: (value) => edit({ ...draft, fixedProbes: value }),
              })),
            h('div', { style: card },
              h('div', { style: { padding: '12px 0 0', fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' } }, t('triggers')),
              ...TRIGGER_IDS.map((id, index) => row(h, [
                h('div', { key: 'name', style: title }, t(`trigger.${id}`)),
                h('p', { key: 'detail', style: detail }, t(`trigger.${id}.detail`)),
                id === 'token-interval' && draft.triggers[id] === true ? h('input', {
                  key: 'interval',
                  'data-harness-interval': 'yes',
                  type: 'number',
                  min: 1,
                  step: 1,
                  disabled: locked,
                  value: draft.contextTokenInterval,
                  'aria-label': t('interval'),
                  onChange: (event) => edit({ ...draft, contextTokenInterval: event.target.value }),
                  style: {
                    marginTop: '8px',
                    width: '160px',
                    height: '32px',
                    padding: '0 10px',
                    border: '0.5px solid var(--dsw-alias-border-l3)',
                    borderRadius: 'var(--dsw-radius-sm, 8px)',
                    background: 'var(--dsw-alias-bg-layer-1)',
                    color: 'var(--dsw-alias-label-primary)',
                    font: 'inherit',
                    fontSize: '13px',
                  },
                }) : null,
              ], toggle(h, {
                name: `trigger-${id}`,
                label: t(`trigger.${id}`),
                checked: draft.triggers[id] === true,
                disabled: locked,
                onChange: (value) => edit({ ...draft, triggers: { ...draft.triggers, [id]: value } }),
              }), index === 0)),
              h('div', { style: { padding: '12px 0 0', fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)', borderTop: '0.5px solid var(--dsw-alias-border-l3)' } }, t('rulesConfig')),
              ...RULE_IDS.map((id) => row(h, [
                h('div', { key: 'name', style: title }, t(`rule.${id}`)),
                h('p', { key: 'detail', style: detail }, t(`rule.${id}.detail`)),
              ], h('div', {
                key: 'side',
                style: { display: 'flex', alignItems: 'center', gap: '8px' },
              },
              pill(h, t((status?.rules ?? []).find((rule) => rule.ruleId === id)?.status ?? 'Untested'), (status?.rules ?? []).find((rule) => rule.ruleId === id)?.status ?? 'Untested'),
              toggle(h, {
                name: `rule-${id}`,
                label: t(`rule.${id}`),
                checked: draft.rules[id] === true,
                disabled: locked,
                onChange: (value) => edit({ ...draft, rules: { ...draft.rules, [id]: value } }),
              })))))),
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-smart': 'yes' },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
              h('div', null,
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('h3', { style: { ...title, fontSize: '13px' } }, t('smartTitle')),
                  pill(h, t('smartBadge'), 'neutral')),
                h('p', { style: { ...hint, marginTop: '2px' } }, t('smartHint'))),
              toggle(h, {
                name: 'smart-probes',
                label: t('smartTitle'),
                checked: draft.smartProbes,
                disabled: saveState === 'saving',
                onChange: (value) => edit({ ...draft, smartProbes: value }),
              })),
            h('div', { style: card }, row(h, [
              h('div', { key: 'name', style: title }, t('smartModel')),
              h('input', {
                key: 'model',
                'data-harness-smart-model': 'yes',
                type: 'text',
                value: draft.smartModel,
                disabled: draft.smartProbes !== true || saveState === 'saving',
                placeholder: t('smartPlaceholder'),
                'aria-label': t('smartModel'),
                onChange: (event) => edit({ ...draft, smartModel: event.target.value }),
                style: {
                  marginTop: '8px',
                  width: '100%',
                  maxWidth: '280px',
                  height: '32px',
                  padding: '0 10px',
                  border: '0.5px solid var(--dsw-alias-border-l3)',
                  borderRadius: 'var(--dsw-radius-sm, 8px)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  color: 'var(--dsw-alias-label-primary)',
                  font: 'inherit',
                  fontSize: '13px',
                },
              }),
            ], null, true))),
          h('div', { style: { display: 'grid', gap: '10px' } },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('overview')),
            h('div', { style: { ...card, padding: '12px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: '12px' } },
              metric(h, t('checks'), String(summary.checks ?? 0)),
              metric(h, t('fired'), String(summary.fired ?? 0)),
              metric(h, t('hardFails'), String(summary.hardRuleFails ?? 0)),
              metric(h, t('cacheHit'), cache),
              metric(h, t('prefixBytes'), String(summary.prefixBytes ?? 0)))),
          h('div', { style: card }, (status?.ticks ?? []).length === 0
            ? h('p', { style: { ...hint, padding: '12px 0' } }, t('empty'))
            : (status.ticks ?? []).slice(-6).reverse().map((tick, index) => row(h, [
              h('div', { key: 'kind', style: title }, t(tick.kind || 'manual')),
              h('p', { key: 'meta', style: detail }, `${t(tick.action)} · ${tick.fire ? t('fired') : t('no')}`),
            ], tick.ruleId ? pill(h, labelOf(t, `rule.${tick.ruleId}`) || t(tick.action), tick.action === 'warn' || tick.action === 'intervene' ? 'warning' : 'neutral') : pill(h, t(tick.action), tick.action), index === 0))),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              'data-harness-save': 'yes',
              disabled: saveState === 'saving',
              onClick: save,
              style: buttonStyle(true, saveState === 'saving'),
            }, saveState === 'saving' ? t('saving') : t('save')),
            h('button', {
              type: 'button',
              disabled: checkState === 'checking',
              onClick: runCheck,
              style: buttonStyle(false, checkState === 'checking'),
            }, checkState === 'checking' ? t('checking') : t('check')),
            saveState === 'saved' ? h('span', { role: 'status', 'data-harness-toast': 'saved', style: { color: 'var(--dsw-alias-state-success-primary)', fontSize: '13px' } }, t('saved')) : null,
            saveState === 'failed' ? h('span', { role: 'status', 'data-harness-toast': 'failed', style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '13px' } }, t('saveFailed')) : null,
            checkState === 'failed' ? h('span', { role: 'status', style: hint }, t('checkFailed')) : null),
          error ? h('p', { role: 'status', style: hint }, t('unavailable')) : null)
        })))
      },
    }
  },
})
