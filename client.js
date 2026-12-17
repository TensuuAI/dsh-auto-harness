/** Settings page and the current session's right-sidebar tab. Copy lives in locale/zh.json and locale/en.json. */
const LOCALE_STRINGS = {"zh":{"title":"自动马具","lead":"用检查会话生成上下文检测报告。探针问题来自该会话已经加载的项目说明。","enabled":"启用检测","mode":"模式","observe":"观察","warn":"辅助","intervene":"制动","interval":"上下文间隔（前缀字节）","save":"保存","saving":"正在保存","saved":"已保存","saveFailed":"没有保存","ticks":"最近检测","probes":"探针结论","rules":"规则风险","check":"手动检测","checking":"正在检测","errorContext":"这个会话还没有已保存的轮次，无法立即检测。","checkFailed":"检测失败","refresh":"刷新","interventions":"干预记录","summary":"摘要","reactivate":"重新激活","checks":"检测","fired":"已触发","probeCount":"探针数量","prefixBytes":"前缀字节","hardFails":"硬规则未通过","cacheHit":"缓存命中","cacheRead":"缓存读取","inputTokens":"输入 token","outputTokens":"输出 token","extraCost":"额外成本","notMeasured":"未测量","reminder":"提醒","injected":"已注入","yes":"是","no":"否","level":"级别","empty":"这个会话还没有上下文检测报告。","sidebarLead":"当前会话的上下文检测报告。","session":"会话","action":"动作","fire":"触发","kind":"类型","rule":"规则","status":"状态","tier":"等级","pass":"通过","fail":"未通过","unavailable":"状态暂时不可用","Pass":"通过","Partial":"部分通过","Fail":"未通过","Inconclusive":"无法判定","Stale":"已过期","Untested":"未检测","none":"无","low":"低","medium":"中","high":"高","untested":"未检测","manual":"手动","risk-adaptive":"风险自适应","token-interval":"上下文间隔","compaction-event":"压缩","random-sampling":"随机抽样","hard-rules":"硬规则","behavioral":"行为","modeObserveHint":"记录检测报告。对话内容不会被改动。","modeWarnHint":"展示报告里的处理建议。对话内容不会被改动。","modeInterveneHint":"为下一轮排队一条提醒。不会暂停或终止会话。","fixedTitle":"固定探针","fixedHint":"在本机完成检测，不会额外调用模型。","smartTitle":"智能探针","smartBadge":"可选","smartHint":"风险升高时再请模型复查。关闭后，固定探针仍然可用。","smartModel":"模型","smartPlaceholder":"provider/model","triggers":"触发点","rulesConfig":"探针规则","every-turn":"每轮检测","tool-call":"工具调用","trigger.every-turn":"每轮检测","trigger.every-turn.detail":"每一轮都在本机检测。","trigger.token-interval":"Token 间隔","trigger.token-interval.detail":"当前缀增长达到这个字节数时检测。","trigger.compaction":"上下文压缩","trigger.compaction.detail":"上下文被压缩时检测。","trigger.tool-call":"高风险工具","trigger.tool-call.detail":"这一轮调用了 shell、编辑或破坏性工具时检测。工具本身仍会执行。","trigger.manual":"手动触发","trigger.manual.detail":"点击手动检测时再查这一轮。","healthOk":"正常","healthWatch":"注意","healthRisk":"高风险","tabRules":"规则状态","tabChecks":"检测记录","tabProbes":"探针结论","alerts":"告警","activity":"动态","overview":"概览","emptyTitle":"还没有报告","emptyAction":"立即检测","prefixShort":"前缀","cacheShort":"缓存命中","disabled":"已关闭","placementTitle":"会话面板","placementHint":"选择这个会话的自动马具出现在哪里。","placementSessionTab":"顶部会话标签","placementSidebar":"右侧边栏","placementSessionHint":"放在聊天和轨迹旁边的标签。","placementSidebarHint":"放在右侧边栏的标签。","sectionModel":"01 检测模型","sectionModelHint":"检查会话使用这里选择的模型和思考强度（推理等级）。选项与主会话模型选择器相同。模型留空时跟随主会话。","primaryModel":"主会话模型","sectionNodes":"02 检测节点","sectionNodesHint":"固定节点决定何时生成报告。问题仍由检查会话生成。","tokenNodes":"Token 节点","tokenNodesHint":"例如 32K, 64K, 128K。K 表示 1024 个 token。","detectCompaction":"压缩后","detectCompactionHint":"上下文被压缩后生成一份报告。","detectManual":"手动检测","detectManualHint":"点击立即检测时生成报告。","smartNodes":"智能节点","smartNodesHint":"可选。无论开关如何，固定节点都会继续工作。","sectionStrategy":"03 探针生成策略","sectionStrategyHint":"提示策略是固定的。问题和规则依据来自已经加载的项目说明。","probeTemplate":"提示模板","templateStandard":"标准","templateLightweight":"轻量","templateStrict":"严格","probeInstructions":"自定义要求","probeDifficulty":"难度","difficultySimple":"简单","difficultyMixed":"混合","difficultyStrict":"严格","smartStrategy":"智能策略","smartStrategyHint":"可选。固定提示策略仍然使用。","sectionReport":"04 检测报告","sectionReportHint":"根据探针回答撰写报告的提示。留空则使用内置提示。","reportPrompt":"报告提示","sectionMode":"05 干预模式","sectionCost":"06 成本控制","sectionCostHint":"自动报告的额外 token 超过上下文的这个比例后，跳过后续自动报告。手动检测仍会运行。","extraCostCap":"额外开销上限","exportHistory":"导出记录","reportTitle":"上下文检测报告","nodeManual":"手动检测","nodeCompaction":"压缩后","kpiNode":"检测节点","kpiCompaction":"压缩次数","kpiProbes":"探针数量","kpiCache":"分支缓存命中率","kpiCost":"本次额外开销","qaTitle":"探针问答","question":"问题","branchAnswer":"分支回答","ruleBasis":"已知规则依据","findings":"检测发现","conclusion":"综合结论","recommendation":"处理建议","statusNormal":"正常","statusWatch":"建议关注","statusDrift":"存在偏离","history":"历史报告","estimate":"估算","errorWorkspace":"这个会话没有工作区，检查会话无法加载项目说明。","errorProbes":"检查会话没有返回探针问题。","errorReport":"检查会话没有返回报告。","errorBranch":"分支没有回答。","errorInspector":"检查会话没有完成。","monitorStatus":"监控状态","monitorModel":"模型","monitorStrategy":"策略","contextTokens":"当前上下文","totalChecks":"检测次数","totalExtraCost":"额外开销","historyTitle":"检测历史","modelConfig":"模型配置","openSession":"打开会话","modelFollow":"跟随会话","retentionTitle":"会话保留","retentionHint":"临时模式保存报告后释放内部会话。调试模式保留检查会话和探针会话，可以打开查看。研究模式同时保留快照、问答、配置和实验记录。","retentionTemporary":"临时","retentionDebug":"调试","retentionResearch":"研究","badgeIdle":"未检测","badgeOpenPanel":"在自动马具中查看","badgeClose":"关闭"},"en":{"title":"Auto harness","lead":"Generate a context detection report from an inspector session. Probe questions come from the instructions that session already loaded.","enabled":"Enable checks","mode":"Mode","observe":"Observe","warn":"Assist","intervene":"Brake","interval":"Context interval (prefix bytes)","save":"Save","saving":"Saving","saved":"Saved","saveFailed":"Not saved","ticks":"Recent checks","probes":"Probe verdicts","rules":"Rule risk","check":"Run check now","checking":"Checking","errorContext":"This session has no stored turn to check yet.","checkFailed":"Check failed","refresh":"Refresh","interventions":"Interventions","summary":"Summary","reactivate":"Reactivate","checks":"Checks","fired":"Fired","probeCount":"Probe count","prefixBytes":"Prefix bytes","hardFails":"Hard-rule fails","cacheHit":"Cache hit","cacheRead":"Cache read","inputTokens":"Input tokens","outputTokens":"Output tokens","extraCost":"Extra cost","notMeasured":"not measured","reminder":"Reminder","injected":"Injected","yes":"Yes","no":"No","level":"Level","empty":"No context detection report for this session yet.","sidebarLead":"Context detection report for this session.","session":"Session","action":"Action","fire":"Fire","kind":"Kind","rule":"Rule","status":"Status","tier":"Tier","pass":"Pass","fail":"Fail","unavailable":"Status is unavailable","Pass":"Pass","Partial":"Partial","Fail":"Fail","Inconclusive":"Inconclusive","Stale":"Stale","Untested":"Untested","none":"None","low":"Low","medium":"Medium","high":"High","untested":"Untested","manual":"Manual","risk-adaptive":"Risk adaptive","token-interval":"Token interval","compaction-event":"Compaction","random-sampling":"Random sample","hard-rules":"Hard rules","behavioral":"Behavioral","modeObserveHint":"Record the detection report. The transcript stays unchanged.","modeWarnHint":"Show the report recommendation. The transcript stays unchanged.","modeInterveneHint":"Queue one reminder for the next turn. The session is not paused or stopped.","fixedTitle":"Fixed probes","fixedHint":"Local checks. They do not call another model.","smartTitle":"Smart probes","smartBadge":"Optional","smartHint":"Ask a model to recheck elevated risk. Fixed probes keep working when this is off.","smartModel":"Model","smartPlaceholder":"provider/model","triggers":"Trigger points","rulesConfig":"Probe rules","every-turn":"Every turn","tool-call":"Tool call","trigger.every-turn":"Every turn","trigger.every-turn.detail":"Check each turn on this machine.","trigger.token-interval":"Token interval","trigger.token-interval.detail":"Check when the prefix grows by this many bytes.","trigger.compaction":"Compaction","trigger.compaction.detail":"Check when the context is compacted.","trigger.tool-call":"High-risk tool","trigger.tool-call.detail":"Check a turn that calls a shell, edit, or destructive tool. The tool still runs.","trigger.manual":"Manual","trigger.manual.detail":"Check when you press Run check now.","healthOk":"Clear","healthWatch":"Watch","healthRisk":"High risk","tabRules":"Rule status","tabChecks":"Checks","tabProbes":"Probe verdicts","alerts":"Alerts","activity":"Activity","overview":"Overview","emptyTitle":"No report yet","emptyAction":"Run check now","prefixShort":"Prefix","cacheShort":"Cache hit","disabled":"Disabled","placementTitle":"Session panel","placementHint":"Choose where this session's Auto harness view appears.","placementSessionTab":"Top session tab","placementSidebar":"Right sidebar","placementSessionHint":"A tab beside Chat and Trajectory.","placementSidebarHint":"A tab in the right sidebar.","sectionModel":"01 Inspector model","sectionModelHint":"The inspector session uses this model and reasoning effort. The choices match the session model picker. An unset model follows the primary session.","primaryModel":"Primary model","sectionNodes":"02 Detection nodes","sectionNodesHint":"Fixed nodes decide when a report runs. The questions are still generated in the inspector session.","tokenNodes":"Token nodes","tokenNodesHint":"Example: 32K, 64K, 128K. K means 1024 tokens.","detectCompaction":"After compaction","detectCompactionHint":"Run a report when the context is compacted.","detectManual":"Manual check","detectManualHint":"Run a report from Run check now.","smartNodes":"Smart nodes","smartNodesHint":"Optional. Fixed nodes keep running either way.","sectionStrategy":"03 Probe strategy","sectionStrategyHint":"The prompt strategy is fixed. Questions and their rule basis come from the loaded instructions.","probeTemplate":"Prompt template","templateStandard":"Standard","templateLightweight":"Lightweight","templateStrict":"Strict","probeInstructions":"Custom requirements","probeDifficulty":"Difficulty","difficultySimple":"Simple","difficultyMixed":"Mixed","difficultyStrict":"Strict","smartStrategy":"Smart strategy","smartStrategyHint":"Optional. The fixed prompt strategy stays in use.","sectionReport":"04 Detection report","sectionReportHint":"Prompt used to write the report from the probe answers. Leave it empty to use the built-in prompt.","reportPrompt":"Report prompt","sectionMode":"05 Intervention","sectionCost":"06 Cost control","sectionCostHint":"Skip later automatic reports when their extra tokens pass this share of the context. A manual check still runs.","extraCostCap":"Extra cost cap","exportHistory":"Export history","reportTitle":"Context detection report","nodeManual":"Manual check","nodeCompaction":"After compaction","kpiNode":"Detection node","kpiCompaction":"Compactions","kpiProbes":"Probes","kpiCache":"Branch cache hit","kpiCost":"Extra cost","qaTitle":"Probe questions","question":"Question","branchAnswer":"Branch answer","ruleBasis":"Rule basis","findings":"Findings","conclusion":"Conclusion","recommendation":"Recommendation","statusNormal":"Normal","statusWatch":"Needs attention","statusDrift":"Drift observed","history":"Earlier reports","estimate":"Estimate","errorWorkspace":"This session has no workspace, so the inspector session could not load project instructions.","errorProbes":"The inspector session did not return probe questions.","errorReport":"The inspector session did not return a report.","errorBranch":"The branch did not answer.","errorInspector":"The inspector session did not finish.","monitorStatus":"Monitoring","monitorModel":"Model","monitorStrategy":"Strategy","contextTokens":"Context tokens","totalChecks":"Total checks","totalExtraCost":"Extra cost","historyTitle":"Detection history","modelConfig":"Model config","openSession":"Open session","modelFollow":"Follow session","retentionTitle":"Session retention","retentionHint":"Temporary keeps the report and releases internal agents. Debug keeps the inspector and probe sessions so they can be opened. Research also keeps the snapshot, questions, config, and experiment record.","retentionTemporary":"Temporary","retentionDebug":"Debug","retentionResearch":"Research","badgeIdle":"Unchecked","badgeOpenPanel":"View in Auto harness","badgeClose":"Close"}}
window.__ModuleLoader__.load({
  id: 'dsh-auto-harness',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const createPortal = (() => {
      try { return require('react-dom').createPortal } catch { return null }
    })()
    const NS = 'dshAutoHarness'
    const MODES = ['observe', 'warn', 'intervene']
    const TEMPLATES = ['standard', 'lightweight', 'strict']
    const DIFFICULTIES = ['simple', 'mixed', 'strict']

    const card = {
      border: '0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l4))',
      background: 'var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2))',
      borderRadius: 'var(--dsw-radius-xl, 20px)',
      padding: '4px 16px',
    }
    const hint = { margin: 0, color: 'var(--dsw-alias-label-secondary)', fontSize: '13px', lineHeight: '20px' }
    const title = { margin: 0, fontSize: '14px', lineHeight: '22px', fontWeight: 500 }
    const detail = { margin: '2px 0 0', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px', lineHeight: '18px' }
    const fieldStyle = {
      width: '100%',
      maxWidth: '360px',
      boxSizing: 'border-box',
      height: '32px',
      padding: '0 10px',
      border: '0.5px solid var(--dsw-alias-border-l3)',
      borderRadius: 'var(--dsw-radius-sm, 8px)',
      background: 'var(--dsw-alias-bg-layer-1)',
      color: 'var(--dsw-alias-label-primary)',
      font: 'inherit',
      fontSize: '13px',
    }
    const areaStyle = { ...fieldStyle, height: '88px', maxWidth: '100%', padding: '8px 10px', resize: 'vertical' }

    function labelOf(t, key) {
      const text = t(key)
      return text === key ? '' : text
    }

    function draftFrom(settings) {
      const mode = settings?.mode === 'warn' || settings?.mode === 'intervene' ? settings.mode : 'observe'
      const template = settings?.probeTemplate
      const difficulty = settings?.probeDifficulty
      const count = Math.floor(Number(settings?.probeCount))
      const cap = Number(settings?.extraCostCap)
      return {
        enabled: settings?.enabled !== false,
        mode,
        panelPlacement: settings?.panelPlacement === 'sidebar' ? 'sidebar' : 'session-tab',
        inspectorModel: typeof settings?.inspectorModel === 'string' ? settings.inspectorModel : '',
        inspectorReasoningEffort: typeof settings?.inspectorReasoningEffort === 'string' ? settings.inspectorReasoningEffort : '',
        tokenNodes: typeof settings?.tokenNodes === 'string' && settings.tokenNodes.trim() ? settings.tokenNodes : '32K, 64K, 128K',
        detectCompaction: settings?.detectCompaction !== false,
        detectManual: settings?.detectManual !== false,
        smartNodes: settings?.smartNodes === true,
        probeTemplate: template === 'lightweight' || template === 'strict' ? template : 'standard',
        probeInstructions: typeof settings?.probeInstructions === 'string' ? settings.probeInstructions : '',
        probeDifficulty: difficulty === 'simple' || difficulty === 'strict' ? difficulty : 'mixed',
        probeCount: count >= 1 && count <= 8 ? count : 3,
        smartStrategy: settings?.smartStrategy === true,
        reportPrompt: typeof settings?.reportPrompt === 'string' ? settings.reportPrompt : '',
        extraCostCap: Number.isFinite(cap) && cap >= 0 && cap <= 1 ? cap : 0.05,
        retention: settings?.retention === 'debug' || settings?.retention === 'research' ? settings.retention : 'temporary',
      }
    }

    function sessionReports(status, sessionId) {
      const reports = Array.isArray(status?.reports) ? status.reports : []
      return reports.filter((report) => report && report.sessionId === sessionId)
    }

    function statusTone(label) {
      if (label === '存在偏离') return 'danger'
      if (label === '建议关注') return 'warning'
      if (label === '正常') return 'success'
      return 'neutral'
    }

    function statusText(t, label) {
      if (label === '正常') return t('statusNormal')
      if (label === '建议关注') return t('statusWatch')
      if (label === '存在偏离') return t('statusDrift')
      return label || ''
    }

    function nodeText(t, node) {
      if (node === 'manual') return t('nodeManual')
      if (node === 'compaction') return t('nodeCompaction')
      return node || t('notMeasured')
    }

    function percent(rate, fallback) {
      if (typeof rate !== 'number' || !Number.isFinite(rate)) return fallback
      return `${(rate * 100).toFixed(1)}%`
    }

    function money(value, fallback) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
      return `$${value.toFixed(4)}`
    }

    function historyLabel(t, report) {
      return `${report.reportNumber} · ${nodeText(t, report.triggerNode)}`
    }

    function reportOrder(report) {
      const value = Number(String(report && report.reportNumber || '').replace('#', ''))
      return Number.isFinite(value) ? value : 0
    }

    /** Same order as src/ui/history.tsx newestFirst: every round, newest first. */
    function newestFirst(reports) {
      return (Array.isArray(reports) ? reports : []).slice().sort((left, right) => reportOrder(right) - reportOrder(left))
    }

    function dockLabel(t, report, checkState) {
      if (checkState === 'checking') return t('checking')
      if (!report) return t('badgeIdle')
      const status = statusText(t, report.statusLabel)
      return report.reportNumber ? `${status} · ${report.reportNumber}` : status
    }

    function dockAccent(report) {
      const tone = report ? statusTone(report.statusLabel) : 'neutral'
      if (tone === 'danger') return 'var(--dsw-alias-state-error-primary)'
      if (tone === 'warning') return 'var(--dsw-alias-state-warn-primary)'
      if (tone === 'success') return 'var(--dsw-alias-state-success-primary)'
      return 'currentColor'
    }

    function reportClock(value) {
      if (typeof value !== 'string' || value.length === 0) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Shanghai',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(date)
    }

    function harnessMark(color) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: '14',
        height: '14',
        fill: 'none',
        'aria-hidden': 'true',
        style: { flex: '0 0 auto', color },
      },
      h('path', {
        d: 'M8 1.6 12.7 3.4v3.9c0 2.9-1.9 4.8-4.7 6.3-2.8-1.5-4.7-3.4-4.7-6.3V3.4L8 1.6Z',
        stroke: 'currentColor',
        strokeWidth: '1.3',
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M5.7 8 7.2 9.5 10.4 6.3',
        stroke: 'currentColor',
        strokeWidth: '1.3',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }))
    }

    function contextTokenText(t, status, sessionId, report) {
      const ticks = Array.isArray(status?.ticks) ? status.ticks : []
      for (let index = ticks.length - 1; index >= 0; index -= 1) {
        const tick = ticks[index]
        if (tick && tick.sessionId === sessionId && typeof tick.prefixBytes === 'number') {
          return String(Math.max(0, Math.round(tick.prefixBytes / 4)))
        }
      }
      if (report && typeof report.contextTokens === 'number') return String(Math.max(0, Math.round(report.contextTokens)))
      return t('notMeasured')
    }

    function sessionExtraCost(t, reports) {
      let sum = 0
      let seen = false
      for (const report of reports) {
        const value = report?.metrics?.estimatedCostUsd
        if (typeof value === 'number' && Number.isFinite(value)) {
          sum += value
          seen = true
        }
      }
      return seen ? money(sum, t('notMeasured')) : t('notMeasured')
    }

    function modelLine(t, report, settings) {
      const joined = [report?.modelProvider, report?.modelName].filter((part) => typeof part === 'string' && part.length > 0).join('/')
      if (joined.length > 0) return report.reasoningEffort ? `${joined} · ${report.reasoningEffort}` : joined
      const configured = settings?.inspectorModel
      if (typeof configured === 'string' && configured.length > 0) {
        return settings.inspectorReasoningEffort ? `${configured} · ${settings.inspectorReasoningEffort}` : configured
      }
      return t('modelFollow')
    }

    function openHidden(workspace, sessionId) {
      if (workspace && typeof workspace.openSession === 'function') {
        try { workspace.openSession(sessionId) } catch { /* A released session stays on disk; opening it is best-effort. */ }
      }
    }

    function reportErrorText(t, code) {
      if (code === 'workspace') return t('errorWorkspace')
      if (code === 'probes') return t('errorProbes')
      if (code === 'report') return t('errorReport')
      if (code === 'branch') return t('errorBranch')
      if (code === 'inspector') return t('errorInspector')
      if (code === 'context') return t('errorContext')
      return ''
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
      inject: ['slots', 'locale', 'remote', 'remote.settings', 'remote.models', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: LOCALE_STRINGS.zh,
          en: LOCALE_STRINGS.en,
        }))
        const t = ctx.locale.bind(NS)
        const modelText = (() => {
          try { return ctx.locale.bind('model') } catch { return (key) => key }
        })()
        const OFF_HIDDEN_PROVIDERS = { 'deepseek-account': true, 'deepseek-official': true }
        function modelPhrase(key) {
          const value = modelText(key)
          if (typeof value === 'string' && value !== key) return value
          const zh = typeof document !== 'undefined' && String(document.documentElement.lang || '').startsWith('zh')
          const fallback = {
            'menu.model': zh ? '模型' : 'Model',
            'menu.effort': zh ? '推理等级' : 'Effort',
            'menu.aria': zh ? '模型与推理等级' : 'Model and reasoning effort',
            'effort.providerDefault': 'Default',
            'empty.models': zh ? '暂无可用模型' : 'No models available.',
            'empty.efforts': zh ? '当前模型未提供推理等级。' : 'This model provides no reasoning effort levels.',
            'provider.account': zh ? 'DeepSeek 账号' : 'DeepSeek Account',
            'trigger.fallback': zh ? '请选择模型' : 'Select model',
          }
          return fallback[key] || key
        }
        function effortChoices(reasoning, providerId) {
          if (!reasoning || !Array.isArray(reasoning.efforts)) return []
          const hidesOff = OFF_HIDDEN_PROVIDERS[providerId] === true
          const offered = hidesOff
            ? reasoning.efforts.filter((effort) => effort && (effort.id !== 'off' || effort.id === reasoning.defaultEffort))
            : reasoning.efforts
          const rows = []
          if (reasoning.defaultEffort === undefined) rows.push({ effort: '', label: modelPhrase('effort.providerDefault') })
          for (const effort of offered) {
            if (!effort || typeof effort.id !== 'string') continue
            rows.push({ effort: effort.id, label: typeof effort.name === 'string' && effort.name ? effort.name : effort.id })
          }
          return rows
        }
        function catalogGroups(catalog) {
          const groups = catalog && Array.isArray(catalog.groups) ? catalog.groups : []
          return groups.map((group) => ({
            id: group.id,
            name: group.id === 'deepseek-account' ? modelPhrase('provider.account') : (group.name || group.id),
            models: Array.isArray(group.models) ? group.models : [],
          }))
        }
        function findRoute(catalog, route) {
          const slash = typeof route === 'string' ? route.indexOf('/') : -1
          if (slash <= 0) return undefined
          const provider = route.slice(0, slash)
          const modelId = route.slice(slash + 1)
          for (const group of catalogGroups(catalog)) {
            if (group.id !== provider) continue
            const model = group.models.find((item) => item && item.id === modelId)
            if (model) return { group, model }
          }
          return undefined
        }
        function InspectorModelPicker(props) {
          const catalog = props.catalog
          const disabled = props.disabled === true
          const route = typeof props.model === 'string' ? props.model : ''
          const effort = typeof props.effort === 'string' ? props.effort : ''
          const [open, setOpen] = React.useState(false)
          const [pane, setPane] = React.useState('root')
          const [box, setBox] = React.useState(null)
          const rootRef = React.useRef(null)
          const menuRef = React.useRef(null)
          const place = React.useCallback(() => {
            const node = rootRef.current
            if (!node) return
            const rect = node.getBoundingClientRect()
            setBox({ top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 252) })
          }, [])
          React.useEffect(() => {
            if (!open) return undefined
            place()
            const close = (event) => {
              if (rootRef.current && rootRef.current.contains(event.target)) return
              if (menuRef.current && menuRef.current.contains(event.target)) return
              setOpen(false)
            }
            document.addEventListener('pointerdown', close)
            window.addEventListener('resize', place)
            window.addEventListener('scroll', place, true)
            return () => {
              document.removeEventListener('pointerdown', close)
              window.removeEventListener('resize', place)
              window.removeEventListener('scroll', place, true)
            }
          }, [open, place])
          const found = findRoute(catalog, route)
          const fallbackRoute = catalog && catalog.default ? `${catalog.default.provider}/${catalog.default.model}` : ''
          const reasoningSource = found || (route === '' ? findRoute(catalog, fallbackRoute) : undefined)
          const reasoning = reasoningSource ? reasoningSource.model.reasoning : undefined
          const providerId = reasoningSource ? reasoningSource.group.id : ''
          const choices = effortChoices(reasoning, providerId)
          const defaultChoice = reasoning && typeof reasoning.defaultEffort === 'string'
            ? choices.find((choice) => choice.effort === reasoning.defaultEffort)
            : undefined
          const matchedEffort = choices.find((choice) => choice.effort === effort)
          const effortLabel = matchedEffort
            ? matchedEffort.label
            : (effort
              ? effort
              : (defaultChoice ? defaultChoice.label : modelPhrase('effort.providerDefault')))
          const selectedEffort = matchedEffort ? effort : (effort ? effort : (defaultChoice ? defaultChoice.effort : ''))
          const modelLabel = route === ''
            ? t('primaryModel')
            : (found ? (found.model.name || found.model.id) : (route || modelPhrase('trigger.fallback')))
          const menuButton = {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            width: '100%',
            minHeight: '32px',
            padding: '6px 8px',
            border: 0,
            borderRadius: 'var(--dsw-radius-sm, 8px)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-primary)',
            font: 'inherit',
            fontSize: '13px',
            lineHeight: '20px',
            cursor: 'pointer',
            textAlign: 'left',
          }
          const chooseModel = (nextRoute, nextReasoning) => {
            const nextEffort = nextReasoning && typeof nextReasoning.defaultEffort === 'string' ? nextReasoning.defaultEffort : ''
            props.onChange({ inspectorModel: nextRoute, inspectorReasoningEffort: nextEffort })
            setPane('root')
            setOpen(false)
          }
          const chooseEffort = (nextEffort) => {
            props.onChange({ inspectorModel: route, inspectorReasoningEffort: nextEffort })
            setPane('root')
            setOpen(false)
          }
          let menu = null
          if (open && pane === 'root') {
            menu = [
              h('button', { key: 'model', type: 'button', role: 'menuitem', onClick: () => setPane('model'), style: menuButton },
                h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, modelPhrase('menu.model')),
                h('span', { style: { marginLeft: 'auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, modelLabel),
                h('span', { 'aria-hidden': 'true', style: { color: 'var(--dsw-alias-label-tertiary)' } }, '›')),
              choices.length === 0 ? null : h('button', {
                key: 'effort',
                type: 'button',
                role: 'menuitem',
                'data-harness-inspector-effort-row': 'yes',
                onClick: () => setPane('effort'),
                style: menuButton,
              },
              h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, modelPhrase('menu.effort')),
              h('span', { style: { marginLeft: 'auto' } }, effortLabel),
              h('span', { 'aria-hidden': 'true', style: { color: 'var(--dsw-alias-label-tertiary)' } }, '›')),
            ]
          } else if (open && pane === 'model') {
            const groups = catalogGroups(catalog)
            menu = [
              h('button', { key: 'back', type: 'button', onClick: () => setPane('root'), style: { ...menuButton, color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' } }, modelPhrase('menu.model')),
              h('button', {
                key: 'primary',
                type: 'button',
                role: 'menuitemradio',
                'aria-checked': route === '' ? 'true' : 'false',
                onClick: () => chooseModel('', undefined),
                style: menuButton,
              }, t('primaryModel')),
              ...groups.flatMap((group) => [
                h('div', { key: `label:${group.id}`, style: { padding: '6px 8px 2px', color: 'var(--dsw-alias-label-tertiary)', fontSize: '11px', lineHeight: '16px' } }, group.name),
                ...group.models.map((model) => h('button', {
                  key: `${group.id}/${model.id}`,
                  type: 'button',
                  role: 'menuitemradio',
                  'aria-checked': route === `${group.id}/${model.id}` ? 'true' : 'false',
                  onClick: () => chooseModel(`${group.id}/${model.id}`, model.reasoning),
                  style: menuButton,
                }, model.name || model.id)),
              ]),
              groups.length === 0 ? h('p', { key: 'empty', style: hint }, modelPhrase('empty.models')) : null,
            ]
          } else if (open) {
            menu = [
              h('button', { key: 'back', type: 'button', onClick: () => setPane('root'), style: { ...menuButton, color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' } }, modelPhrase('menu.effort')),
              ...choices.map((choice) => h('button', {
                key: choice.effort || 'default',
                type: 'button',
                role: 'menuitemradio',
                'data-harness-effort-option': choice.effort || 'default',
                'aria-checked': choice.effort === selectedEffort ? 'true' : 'false',
                onClick: () => chooseEffort(choice.effort),
                style: menuButton,
              }, choice.label)),
              choices.length === 0 ? h('p', { key: 'empty', style: hint }, modelPhrase('empty.efforts')) : null,
            ]
          }
          return h('div', { ref: rootRef, style: { position: 'relative', maxWidth: '360px' } },
            h('button', {
              type: 'button',
              'data-harness-inspector-model': 'yes',
              'aria-haspopup': 'menu',
              'aria-expanded': open ? 'true' : 'false',
              'aria-label': effortLabel ? `${modelLabel}, ${effortLabel}` : modelLabel,
              disabled,
              onClick: () => { if (!disabled) { setPane('root'); setOpen((current) => !current) } },
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                maxWidth: '360px',
                height: '28px',
                padding: '0 8px',
                border: 0,
                borderRadius: 'var(--dsw-radius-sm, 8px)',
                background: 'var(--dsw-alias-bg-layer-1)',
                boxShadow: 'inset 0 0 0 0.5px var(--dsw-alias-border-l3)',
                color: 'var(--dsw-alias-label-secondary)',
                font: 'inherit',
                fontSize: '13px',
                lineHeight: '20px',
                cursor: disabled ? 'default' : 'pointer',
              },
            },
            h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, modelLabel),
            effortLabel ? h('span', { 'data-harness-inspector-effort': selectedEffort || 'default', style: { color: 'var(--dsw-alias-label-tertiary)' } }, effortLabel) : null,
            h('span', { 'aria-hidden': 'true', style: { marginLeft: 'auto' } }, '▾')),
            menu === null || box === null ? null : (createPortal || ((node) => node))(h('div', {
              ref: menuRef,
              role: 'menu',
              'data-harness-model-menu': pane,
              'aria-label': modelPhrase('menu.aria'),
              style: {
                position: 'fixed',
                zIndex: 1100,
                top: `${box.top}px`,
                left: `${box.left}px`,
                boxSizing: 'border-box',
                width: 'min(240px, calc(100vw - 24px))',
                maxHeight: '360px',
                overflow: 'auto',
                padding: '4px',
                borderRadius: 'var(--dsw-radius-md, 12px)',
                background: 'var(--dsw-alias-bg-layer-1)',
                boxShadow: 'var(--dsw-elevation-prominent, 0 8px 24px rgb(0 0 0 / 16%))',
                color: 'var(--dsw-alias-label-primary)',
              },
            }, menu), document.body))
        }

        const tabId = 'dsh-auto-harness'
        function useHarnessSession(sessionId) {
          const [status, setStatus] = React.useState(null)
          const [error, setError] = React.useState(false)
          const [checkState, setCheckState] = React.useState('idle')
          const [failure, setFailure] = React.useState('')
          const [selected, setSelected] = React.useState('')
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
          const runCheck = React.useCallback(() => {
            if (sessionId.length === 0 || checkState === 'checking') return
            setCheckState('checking')
            setFailure('')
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
                const problem = reportErrorText(t, body && body.reportError)
                setFailure(problem)
                setCheckState(problem || body?.report === undefined ? 'failed' : 'idle')
                if (body && body.report && body.report.reportNumber) setSelected(body.report.reportNumber)
              })
              .catch(() => { setCheckState('failed') })
          }, [sessionId, checkState])
          const reports = sessionReports(status, sessionId)
          const report = reports.find((item) => item.reportNumber === selected) ?? reports[reports.length - 1]
          return { status, error, checkState, failure, selected, setSelected, reports, report, load, runCheck }
        }

        function useRoundOpen(rounds) {
          const newestId = rounds[0] ? rounds[0].reportNumber : ''
          const [pinned, setPinned] = React.useState('')
          React.useEffect(() => { setPinned('') }, [newestId])
          const openId = pinned === 'closed' ? '' : (pinned || newestId)
          const toggle = (id, open) => { setPinned(open ? 'closed' : id) }
          return { openId, toggle }
        }

        function historyList(rounds, openId, toggle, bodyFor) {
          return h('div', { 'data-harness-history': 'yes', style: { display: 'grid', gap: '8px' } },
            h('h3', { style: title }, t('historyTitle')),
            rounds.map((item) => {
              const open = item.reportNumber === openId
              return h('div', {
                key: item.reportNumber,
                'data-harness-history-item': item.reportNumber,
                'data-harness-history-open': open ? 'yes' : 'no',
                style: { display: 'grid', gap: '8px' },
              },
              h('button', {
                type: 'button',
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => { toggle(item.reportNumber, open) },
                style: {
                  textAlign: 'left',
                  border: 0,
                  borderRadius: 'var(--dsw-radius-md, 12px)',
                  padding: '8px 12px',
                  background: open ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                  boxShadow: 'inset 0 0 0 0.5px var(--dsw-alias-border-l3)',
                  color: 'var(--dsw-alias-label-primary)',
                  cursor: 'pointer',
                  font: 'inherit',
                },
              }, historyLabel(t, item)),
              open ? bodyFor(item) : null)
            }))
        }

        function SessionHarnessPanel(props) {
          const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
          const placement = props.placement === 'sidebar' ? 'sidebar' : 'session-tab'
          const session = useHarnessSession(sessionId)
          const { status, error, checkState, failure, reports, load, runCheck } = session
          const rounds = newestFirst(reports)
          const roundState = useRoundOpen(rounds)
          const report = rounds[0]
          const empty = report === undefined
          const settings = status?.settings ?? {}
          const mode = settings.mode === 'warn' || settings.mode === 'intervene' ? settings.mode : 'observe'
          const enabled = settings.enabled !== false
          const strategy = typeof settings.probeTemplate === 'string' ? `${settings.probeTemplate} · ${settings.probeCount ?? 3}` : t('notMeasured')
          return h('section', {
            'aria-label': t('reportTitle'),
            'data-harness-session': sessionId,
            'data-harness-session-empty': empty ? 'yes' : 'no',
            'data-harness-check-state': checkState,
            'data-harness-placement': placement,
            'data-harness-report': report ? report.reportNumber : '',
            style: {
              display: 'grid',
              alignContent: 'start',
              gap: '16px',
              padding: placement === 'sidebar' ? '12px' : '20px 24px',
              width: '100%',
              maxWidth: placement === 'sidebar' ? '100%' : '880px',
              overflow: 'auto',
              height: '100%',
              boxSizing: 'border-box',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'inherit',
            },
          },
          h('div', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' } },
            h('div', { style: { display: 'grid', gap: '6px', minWidth: 0 } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                h('h2', { style: { margin: 0, fontSize: '18px', lineHeight: '28px', fontWeight: 500 } }, t('title')),
                empty ? null : pill(h, statusText(t, report.statusLabel), statusTone(report.statusLabel))),
              h('p', { style: hint }, t('sidebarLead'))),
            h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
              h('button', {
                type: 'button',
                'data-harness-session-check': 'yes',
                disabled: sessionId.length === 0 || checkState === 'checking',
                onClick: runCheck,
                style: buttonStyle(true, sessionId.length === 0 || checkState === 'checking'),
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
              }, refreshIcon()))),
          checkState === 'failed' ? h('p', { role: 'status', style: hint }, failure || t('checkFailed')) : null,
          error ? h('p', { role: 'status', style: hint }, t('unavailable')) : null,
          h('div', {
            'data-harness-monitor': 'yes',
            style: { ...card, padding: '12px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px 16px' },
          },
          metric(h, t('monitorStatus'), enabled ? t(mode) : t('disabled')),
          metric(h, t('monitorModel'), modelLine(t, report, settings)),
          metric(h, t('monitorStrategy'), strategy),
          metric(h, t('contextTokens'), contextTokenText(t, status, sessionId, report)),
          metric(h, t('totalChecks'), String(reports.length)),
          metric(h, t('totalExtraCost'), sessionExtraCost(t, reports))),
          empty ? h('div', {
            style: { ...card, padding: '28px 20px', display: 'grid', gap: '8px', justifyItems: 'start' },
          },
          h('p', { 'data-harness-session-empty-copy': 'yes', style: { ...title, fontSize: '16px' } }, t('emptyTitle')),
          h('p', { style: hint }, t('empty')),
          h('button', {
            type: 'button',
            onClick: runCheck,
            disabled: sessionId.length === 0 || checkState === 'checking',
            style: buttonStyle(true, sessionId.length === 0 || checkState === 'checking'),
          }, t('emptyAction'))) : historyList(rounds, roundState.openId, roundState.toggle, (item) => {
            const metrics = item.metrics ?? {}
            return h(React.Fragment, null,
            h('div', {
              'data-harness-session-cost': 'yes',
              style: { ...card, padding: '12px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px 16px' },
            },
            metric(h, t('kpiNode'), nodeText(t, item.triggerNode)),
            metric(h, t('kpiCompaction'), String(item.compactionCount ?? 0)),
            metric(h, t('kpiProbes'), String(item.probeCount ?? 0)),
            metric(h, t('kpiCache'), percent(metrics.branchCacheHitRate, t('notMeasured'))),
            metric(h, t('kpiCost'), `${money(metrics.estimatedCostUsd, t('notMeasured'))} · ${t('estimate')}`)),
            h('div', { style: { display: 'grid', gap: '8px' } },
              h('h3', { style: title }, t('qaTitle')),
              (item.qaPairs ?? []).map((pair, index) => h('article', {
                key: `${item.reportNumber}:${index}`,
                style: { ...card, padding: '12px 16px', display: 'grid', gap: '8px' },
              },
              h('div', null, h('div', { style: detail }, t('question')), h('p', { style: { ...title, marginTop: '2px' } }, pair.question)),
              h('div', null, h('div', { style: detail }, t('branchAnswer')), h('p', { style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px', whiteSpace: 'pre-wrap' } }, pair.branchAnswer)),
              h('div', null, h('div', { style: detail }, t('ruleBasis')), h('p', { style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px' } }, pair.ruleBasis))))),
            h('div', { style: { display: 'grid', gap: '8px' } },
              h('h3', { style: title }, t('findings')),
              (item.findings ?? []).length === 0
                ? h('p', { style: hint }, t('empty'))
                : item.findings.map((finding, index) => h('article', {
                  key: `${finding.title}:${index}`,
                  style: { ...card, padding: '12px 16px', display: 'grid', gap: '4px' },
                },
                h('div', { style: title }, finding.title),
                h('p', { style: { margin: 0, fontSize: '13px', lineHeight: '20px' } }, finding.detail)))),
            h('article', { style: { ...card, padding: '12px 16px', display: 'grid', gap: '4px' } },
              h('h3', { style: title }, t('conclusion')),
              h('p', { style: { margin: 0, fontSize: '14px', lineHeight: '22px', whiteSpace: 'pre-wrap' } }, item.summary)),
            h('article', { style: { ...card, padding: '12px 16px', display: 'grid', gap: '4px' } },
              h('h3', { style: title }, t('recommendation')),
              h('p', { style: { margin: 0, fontSize: '14px', lineHeight: '22px', whiteSpace: 'pre-wrap' } }, item.recommendation)),
            h('div', { style: { display: 'grid', gap: '4px' } },
              h('div', { style: detail }, t('modelConfig')),
              h('p', { 'data-harness-model-config': 'yes', style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px' } }, modelLine(t, item, settings))),
            item.released === false ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              item.inspectorSessionId ? h('button', {
                type: 'button',
                'data-harness-open-session': item.inspectorSessionId,
                onClick: () => openHidden(ctx.uiWorkspace, item.inspectorSessionId),
                style: buttonStyle(false, false),
              }, t('openSession')) : null,
              (item.probeSessionIds ?? []).map((id) => h('button', {
                key: id,
                type: 'button',
                'data-harness-open-session': id,
                onClick: () => openHidden(ctx.uiWorkspace, id),
                style: buttonStyle(false, false),
              }, t('openSession')))) : null,
            h('p', { style: hint }, t(mode)))
          }))
        }

        function openHarnessPanel(sessionId) {
          const right = ctx.sidebarRight
          if (right && typeof right.openTabIn === 'function') {
            try {
              right.openTabIn(sessionId, tabId)
              return
            } catch {
              // The tab still opens from its guide or the conversation tab.
            }
          }
          const guide = document.querySelector(`[data-sidebar-right-guide-entry="${tabId}"]`)
          if (guide instanceof HTMLElement) {
            guide.click()
            return
          }
          const chip = document.querySelector(`[data-sidebar-right-tab="${tabId}"]`)
          if (chip instanceof HTMLElement) {
            chip.click()
            return
          }
          const tabs = document.querySelectorAll('[data-conversation-tabs] [role="tab"]')
          for (const node of tabs) {
            if ((node.textContent || '').replace(/\s+/g, ' ').trim() === t('title') && node instanceof HTMLElement) {
              node.click()
              return
            }
          }
        }

        function HarnessDockPill(props) {
          const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
          const session = useHarnessSession(sessionId)
          const rounds = newestFirst(session.reports)
          const roundState = useRoundOpen(rounds)
          const report = rounds[0]
          const [open, setOpen] = React.useState(false)
          const [hover, setHover] = React.useState(false)
          const rootRef = React.useRef(null)
          const cardRef = React.useRef(null)
          const [place, setPlace] = React.useState(null)
          const placeCard = React.useCallback(() => {
            const node = rootRef.current
            if (!node) return
            const rect = node.getBoundingClientRect()
            const dock = node.closest('[data-composer-dock]')
            const bounds = dock ? dock.getBoundingClientRect() : { left: 12, right: window.innerWidth - 12 }
            const width = Math.min(360, window.innerWidth - 24, Math.max(240, bounds.right - bounds.left))
            const minLeft = Math.max(12, bounds.left)
            const maxLeft = Math.max(minLeft, Math.min(window.innerWidth - width - 12, bounds.right - width))
            const left = Math.max(minLeft, Math.min(rect.right - width, maxLeft))
            setPlace({ left, bottom: Math.max(12, window.innerHeight - rect.top + 8), width })
          }, [])
          React.useEffect(() => {
            if (!open) return undefined
            placeCard()
            const onKey = (event) => {
              if (event.key === 'Escape') setOpen(false)
            }
            const onPointer = (event) => {
              const target = event.target
              if (rootRef.current && rootRef.current.contains(target)) return
              if (cardRef.current && cardRef.current.contains(target)) return
              setOpen(false)
            }
            window.addEventListener('resize', placeCard)
            window.addEventListener('scroll', placeCard, true)
            document.addEventListener('keydown', onKey)
            document.addEventListener('pointerdown', onPointer, true)
            return () => {
              window.removeEventListener('resize', placeCard)
              window.removeEventListener('scroll', placeCard, true)
              document.removeEventListener('keydown', onKey)
              document.removeEventListener('pointerdown', onPointer, true)
            }
          }, [open, placeCard])
          const label = dockLabel(t, report, session.checkState)
          const raised = open || hover
          const busy = session.checkState === 'checking' || sessionId.length === 0
          const popupBody = h('div', {
            ref: cardRef,
            role: 'dialog',
            'aria-label': t('title'),
            'data-harness-dock-card': report ? report.reportNumber : 'empty',
            style: {
              position: 'fixed',
              zIndex: 1100,
              left: place ? `${place.left}px` : '12px',
              bottom: place ? `${place.bottom}px` : '72px',
              width: place ? `${place.width}px` : 'min(360px, calc(100vw - 24px))',
              boxSizing: 'border-box',
              display: 'grid',
              gap: '10px',
              maxHeight: 'min(420px, calc(100vh - 96px))',
              overflow: 'auto',
              padding: '14px 16px',
              borderRadius: 'var(--dsw-radius-lg, 16px)',
              background: 'var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1))',
              color: 'var(--dsw-alias-label-primary)',
              boxShadow: 'var(--dsw-elevation-prominent, 0 12px 32px rgba(0, 0, 0, 0.18))',
              fontSize: '12px',
              lineHeight: '18px',
            },
          },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
              harnessMark(dockAccent(report)),
              report
                ? pill(h, statusText(t, report.statusLabel), statusTone(report.statusLabel))
                : h('span', { style: { fontSize: '13px', fontWeight: 500 } }, t('badgeIdle')),
              report && report.reportNumber
                ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, report.reportNumber)
                : null),
            h('button', {
              type: 'button',
              'aria-label': t('badgeClose'),
              onClick: () => { setOpen(false) },
              style: {
                width: '24px',
                height: '24px',
                border: 0,
                borderRadius: 'var(--dsw-radius-sm, 8px)',
                background: 'transparent',
                color: 'var(--dsw-alias-label-tertiary)',
                cursor: 'pointer',
                font: 'inherit',
                fontSize: '16px',
                lineHeight: '16px',
              },
            }, '×')),
          rounds.length === 0
            ? h('p', { style: { ...hint, fontSize: '12px' } }, t('empty'))
            : historyList(rounds, roundState.openId, roundState.toggle, (item) => {
              const itemMetrics = item.metrics ?? {}
              const itemFindings = Array.isArray(item.findings) ? item.findings.slice(0, 2) : []
              const itemClock = reportClock(item.createdAt)
              return h('div', { style: { display: 'grid', gap: '8px' } },
                h('div', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, [nodeText(t, item.triggerNode), itemClock].filter((part) => part.length > 0).join(' · ')),
                item.summary ? h('p', {
                  style: {
                    margin: 0,
                    fontSize: '13px',
                    lineHeight: '20px',
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  },
                }, item.summary) : null,
                itemFindings.length > 0 ? h('div', { style: { display: 'grid', gap: '4px' } },
                  itemFindings.map((finding, index) => h('div', {
                    key: `${finding.title}:${index}`,
                    style: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' },
                  }, finding.title))) : null,
                h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' } },
                  metric(h, t('kpiProbes'), String(item.probeCount ?? 0)),
                  metric(h, t('kpiCache'), percent(itemMetrics.branchCacheHitRate, t('notMeasured'))),
                  metric(h, t('kpiCost'), money(itemMetrics.estimatedCostUsd, t('notMeasured')))))
            }),
          session.checkState === 'failed' ? h('p', { role: 'status', style: hint }, session.failure || t('checkFailed')) : null,
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              'data-harness-dock-check': 'yes',
              disabled: busy,
              onClick: session.runCheck,
              style: buttonStyle(true, busy),
            }, session.checkState === 'checking' ? t('checking') : t('check')),
            h('button', {
              type: 'button',
              'data-harness-dock-history': 'yes',
              onClick: () => {
                setOpen(false)
                openHarnessPanel(sessionId)
              },
              style: buttonStyle(false, false),
            }, t('badgeOpenPanel'))))
          const portal = createPortal || ((node) => node)
          const popup = open ? portal(popupBody, document.body) : null
          return h('span', {
            ref: rootRef,
            style: { display: 'inline-flex', maxWidth: '100%' },
          },
          h('button', {
            type: 'button',
            'data-harness-dock': 'yes',
            'data-harness-dock-state': report ? statusTone(report.statusLabel) : 'idle',
            'aria-haspopup': 'dialog',
            'aria-expanded': open ? 'true' : 'false',
            'aria-label': label,
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            onClick: () => {
              placeCard()
              setOpen((value) => !value)
            },
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              maxWidth: '240px',
              padding: '1px 8px',
              border: 'none',
              borderRadius: 'var(--dsw-radius-sm, 8px)',
              background: raised ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
              color: raised ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-tertiary)',
              font: 'inherit',
              fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
              lineHeight: '20px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            },
          },
          harnessMark(dockAccent(report)),
          h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, label)),
          popup)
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

        ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'dsh-auto-harness',
          order: 20,
          locale: NS,
        }, function HarnessComposerDock(props) {
          return h(HarnessDockPill, { sessionId: props.sessionId })
        })))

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
          const [catalog, setCatalog] = React.useState(null)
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
            const remoteModels = ctx.remote && ctx.remote.models
            if (remoteModels && typeof remoteModels.catalog === 'function') {
              remoteModels.catalog().then((response) => {
                const value = response && response.ok === true ? response.value : response
                if (value && Array.isArray(value.groups)) setCatalog(value)
              }).catch(() => {})
            }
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
            const count = Math.min(8, Math.max(1, Math.floor(Number(draft.probeCount) || 3)))
            const cap = Math.min(1, Math.max(0, Number(draft.extraCostCap)))
            ctx.remote.settings.describe().then((described) => {
              const view = described?.ok === true ? described.value : described
              const entry = (view?.namespaces ?? []).find((item) => item.ns === 'dsh-auto-harness')
              const ops = [
                { op: 'set', path: ['enabled'], value: draft.enabled === true },
                { op: 'set', path: ['mode'], value: draft.mode },
                { op: 'set', path: ['panelPlacement'], value: draft.panelPlacement === 'sidebar' ? 'sidebar' : 'session-tab' },
                { op: 'set', path: ['inspectorModel'], value: draft.inspectorModel },
                { op: 'set', path: ['inspectorReasoningEffort'], value: draft.inspectorReasoningEffort },
                { op: 'set', path: ['tokenNodes'], value: draft.tokenNodes },
                { op: 'set', path: ['detectCompaction'], value: draft.detectCompaction === true },
                { op: 'set', path: ['detectManual'], value: draft.detectManual === true },
                { op: 'set', path: ['smartNodes'], value: draft.smartNodes === true },
                { op: 'set', path: ['probeTemplate'], value: draft.probeTemplate },
                { op: 'set', path: ['probeInstructions'], value: draft.probeInstructions },
                { op: 'set', path: ['probeDifficulty'], value: draft.probeDifficulty },
                { op: 'set', path: ['probeCount'], value: count },
                { op: 'set', path: ['smartStrategy'], value: draft.smartStrategy === true },
                { op: 'set', path: ['reportPrompt'], value: draft.reportPrompt },
                { op: 'set', path: ['extraCostCap'], value: Number.isFinite(cap) ? cap : 0.05 },
                { op: 'set', path: ['retention'], value: draft.retention === 'debug' || draft.retention === 'research' ? draft.retention : 'temporary' },
              ]
              return ctx.remote.settings.mutate('dsh-auto-harness', ops, entry?.revision)
            }).then((result) => {
              if (result?.ok === false) throw new Error('mutate')
              setSaveState('saved')
              setDraft(null)
              load()
            }).catch(() => { setSaveState('failed') })
          }
          const exportHistory = () => {
            fetch('/dsh-auto-harness/reports', { credentials: 'same-origin', headers: { accept: 'application/json' } })
              .then((response) => {
                if (!response.ok) throw new Error('export')
                return response.blob()
              })
              .then((blob) => {
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = 'dsh-auto-harness-reports.json'
                link.click()
                URL.revokeObjectURL(url)
              })
              .catch(() => { setSaveState('failed') })
          }
          if (draft === null) {
            return h('section', { 'aria-label': t('title'), style: { color: 'var(--dsw-alias-label-primary)' } },
              h('h2', { style: { margin: '0 0 8px', fontSize: '18px', lineHeight: '28px', fontWeight: 500 } }, t('title')),
              error ? h('p', { role: 'status' }, t('unavailable')) : h('p', { style: hint }, t('checking')))
          }
          const busy = saveState === 'saving'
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
                  disabled: busy,
                  onChange: (value) => edit({ ...draft, enabled: value }),
                }))),
            h('p', { style: hint }, t('lead'))),
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-inspector': 'yes' },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionModel')),
            h('p', { style: hint }, t('sectionModelHint')),
            h(InspectorModelPicker, {
              catalog,
              model: draft.inspectorModel,
              effort: draft.inspectorReasoningEffort,
              disabled: busy,
              onChange: (next) => edit({ ...draft, inspectorModel: next.inspectorModel, inspectorReasoningEffort: next.inspectorReasoningEffort }),
            })),
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-fixed': 'yes' },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionNodes')),
            h('p', { style: hint }, t('sectionNodesHint')),
            h('div', { style: card },
              row(h, [
                h('div', { key: 'name', style: title }, t('tokenNodes')),
                h('p', { key: 'detail', style: detail }, t('tokenNodesHint')),
                h('input', {
                  key: 'nodes',
                  'data-harness-token-nodes': 'yes',
                  type: 'text',
                  value: draft.tokenNodes,
                  disabled: busy,
                  'aria-label': t('tokenNodes'),
                  onChange: (event) => edit({ ...draft, tokenNodes: event.target.value }),
                  style: { ...fieldStyle, marginTop: '8px' },
                }),
              ], null, true),
              row(h, [
                h('div', { key: 'name', style: title }, t('detectCompaction')),
                h('p', { key: 'detail', style: detail }, t('detectCompactionHint')),
              ], toggle(h, {
                name: 'detect-compaction',
                label: t('detectCompaction'),
                checked: draft.detectCompaction,
                disabled: busy,
                onChange: (value) => edit({ ...draft, detectCompaction: value }),
              })),
              row(h, [
                h('div', { key: 'name', style: title }, t('detectManual')),
                h('p', { key: 'detail', style: detail }, t('detectManualHint')),
              ], toggle(h, {
                name: 'detect-manual',
                label: t('detectManual'),
                checked: draft.detectManual,
                disabled: busy,
                onChange: (value) => edit({ ...draft, detectManual: value }),
              })))),
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-smart': 'yes' },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
              h('div', null,
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('h3', { style: { ...title, fontSize: '13px' } }, t('smartNodes')),
                  pill(h, t('smartBadge'), 'neutral')),
                h('p', { style: { ...hint, marginTop: '2px' } }, t('smartNodesHint'))),
              toggle(h, {
                name: 'smart-nodes',
                label: t('smartNodes'),
                checked: draft.smartNodes,
                disabled: busy,
                onChange: (value) => edit({ ...draft, smartNodes: value }),
              }))),
          h('div', { style: { display: 'grid', gap: '10px' } },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionStrategy')),
            h('p', { style: hint }, t('sectionStrategyHint')),
            h('div', { style: card },
              row(h, [
                h('div', { key: 'name', style: title }, t('probeTemplate')),
              ], null, true),
              h('div', { style: { padding: '0 0 12px' } }, segments(h, {
                label: t('probeTemplate'),
                value: draft.probeTemplate,
                onChange: (probeTemplate) => edit({ ...draft, probeTemplate }),
                items: TEMPLATES.map((id) => ({ id, label: t(id === 'standard' ? 'templateStandard' : id === 'lightweight' ? 'templateLightweight' : 'templateStrict') })),
              })),
              row(h, [
                h('div', { key: 'name', style: title }, t('probeDifficulty')),
              ], null),
              h('div', { style: { padding: '0 0 12px' } }, segments(h, {
                label: t('probeDifficulty'),
                value: draft.probeDifficulty,
                onChange: (probeDifficulty) => edit({ ...draft, probeDifficulty }),
                items: DIFFICULTIES.map((id) => ({ id, label: t(id === 'simple' ? 'difficultySimple' : id === 'mixed' ? 'difficultyMixed' : 'difficultyStrict') })),
              })),
              row(h, [
                h('div', { key: 'name', style: title }, t('probeCount')),
                h('input', {
                  key: 'count',
                  'data-harness-probe-count': 'yes',
                  type: 'number',
                  min: 1,
                  max: 8,
                  step: 1,
                  value: draft.probeCount,
                  disabled: busy,
                  'aria-label': t('probeCount'),
                  onChange: (event) => edit({ ...draft, probeCount: event.target.value }),
                  style: { ...fieldStyle, marginTop: '8px', maxWidth: '120px' },
                }),
              ], null),
              row(h, [
                h('div', { key: 'name', style: title }, t('probeInstructions')),
                h('textarea', {
                  key: 'instructions',
                  'data-harness-probe-instructions': 'yes',
                  value: draft.probeInstructions,
                  disabled: busy,
                  'aria-label': t('probeInstructions'),
                  onChange: (event) => edit({ ...draft, probeInstructions: event.target.value }),
                  style: { ...areaStyle, marginTop: '8px' },
                }),
              ], null))),
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
            h('div', null,
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                h('h3', { style: { ...title, fontSize: '13px' } }, t('smartStrategy')),
                pill(h, t('smartBadge'), 'neutral')),
              h('p', { style: { ...hint, marginTop: '2px' } }, t('smartStrategyHint'))),
            toggle(h, {
              name: 'smart-strategy',
              label: t('smartStrategy'),
              checked: draft.smartStrategy,
              disabled: busy,
              onChange: (value) => edit({ ...draft, smartStrategy: value }),
            })),
          h('div', { style: { display: 'grid', gap: '10px' } },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionReport')),
            h('p', { style: hint }, t('sectionReportHint')),
            h('textarea', {
              'data-harness-report-prompt': 'yes',
              value: draft.reportPrompt,
              disabled: busy,
              'aria-label': t('reportPrompt'),
              onChange: (event) => edit({ ...draft, reportPrompt: event.target.value }),
              style: areaStyle,
            })),
          h('div', { style: { display: 'grid', gap: '10px' } },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionMode')),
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
          h('div', { style: { display: 'grid', gap: '10px' }, 'data-harness-retention-setting': 'yes' },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('retentionTitle')),
            h('p', { style: hint }, t('retentionHint')),
            segments(h, {
              group: 'retention',
              label: t('retentionTitle'),
              value: draft.retention,
              onChange: (retention) => edit({ ...draft, retention }),
              items: [
                { id: 'temporary', label: t('retentionTemporary') },
                { id: 'debug', label: t('retentionDebug') },
                { id: 'research', label: t('retentionResearch') },
              ],
            })),
          h('div', { style: { display: 'grid', gap: '10px' } },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionCost')),
            h('p', { style: hint }, t('sectionCostHint')),
            h('input', {
              'data-harness-cost-cap': 'yes',
              type: 'number',
              min: 0,
              max: 1,
              step: 0.01,
              value: draft.extraCostCap,
              disabled: busy,
              'aria-label': t('extraCostCap'),
              onChange: (event) => edit({ ...draft, extraCostCap: event.target.value }),
              style: { ...fieldStyle, maxWidth: '120px' },
            })),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              'data-harness-save': 'yes',
              disabled: busy,
              onClick: save,
              style: buttonStyle(true, busy),
            }, busy ? t('saving') : t('save')),
            h('button', {
              type: 'button',
              'data-harness-export': 'yes',
              onClick: exportHistory,
              style: buttonStyle(false, false),
            }, t('exportHistory')),
            saveState === 'saved' ? h('span', { role: 'status', 'data-harness-toast': 'saved', style: { color: 'var(--dsw-alias-state-success-primary)', fontSize: '13px' } }, t('saved')) : null,
            saveState === 'failed' ? h('span', { role: 'status', 'data-harness-toast': 'failed', style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '13px' } }, t('saveFailed')) : null),
          error ? h('p', { role: 'status', style: hint }, t('unavailable')) : null)

        })))
      },
    }
  },
})
