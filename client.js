/** Settings page and the current session's right-sidebar tab. Copy lives in locale/zh.json and locale/en.json. */
window.__ModuleLoader__.load({
  id: '@tensuuai/dsh-auto-harness',
  factory(require) {
    const LOCALE_STRINGS = {"zh":{"title":"注意力检测","lead":"根据已加载的指令提问，并生成一份检查报告。","enabled":"开启检查","mode":"发现问题时","observe":"只记录","warn":"给出建议","intervene":"下一轮提醒","interval":"对话每增长这么多字节就检查一次","save":"保存","saving":"正在保存","saved":"已保存","saveFailed":"没有保存","ticks":"最近的检查","probes":"检查问题的结论","rules":"哪些规则有风险","check":"手动检测","checking":"正在检查","errorContext":"这个会话还没有保存过一轮对话，所以还不能马上检查。","checkFailed":"检查失败","refresh":"刷新","interventions":"处理记录","summary":"摘要","reactivate":"重新启用","checks":"检查","fired":"已发生","probeCount":"问题数量","prefixBytes":"已发送内容的字节数","hardFails":"固定规则未通过","cacheHit":"用到了已有内容","cacheRead":"读到的已有内容","inputTokens":"输入的 token","outputTokens":"输出的 token","extraCost":"多花的费用","notMeasured":"还没测到","reminder":"提醒","injected":"已放进下一轮","yes":"是","no":"否","level":"程度","empty":"这个会话还没有检查报告。","emptyFindings":"本次未发现异常","sidebarLead":"这里是这个会话每一次检查的结果。","session":"会话","action":"动作","fire":"发生","kind":"类型","rule":"规则","status":"状态","tier":"程度","pass":"通过","fail":"未通过","unavailable":"暂时读不到状态","Pass":"通过","Partial":"部分做到","Fail":"未通过","Inconclusive":"这次看不出来","Stale":"已经过时","Untested":"还没检查过","none":"无","low":"低","medium":"中","high":"高","untested":"还没检查过","manual":"手动","risk-adaptive":"风险变高时","token-interval":"对话变长时","compaction-event":"上下文被压缩后","random-sampling":"随机抽查","hard-rules":"固定规则","behavioral":"对照提问","modeObserveHint":"只把检查报告记下来。不会改对话内容。","modeWarnHint":"在报告里写出处理建议。不会改对话内容。","modeInterveneHint":"在你的下一轮对话之前放上这份检查报告的建议。不会暂停或停掉这个会话。","fixedTitle":"每次都会做的检查","fixedHint":"在这台电脑上检查，不会再去调用模型。","smartTitle":"风险变高时再检查","smartBadge":"可选","smartHint":"风险变高时，再请模型看一遍。关掉之后，每次都会做的检查仍然会做。","smartModel":"模型","smartPlaceholder":"provider/model","triggers":"什么时候检查","rulesConfig":"检查哪些规则","every-turn":"每一轮对话后","tool-call":"用了工具时","trigger.every-turn":"每一轮对话后","trigger.every-turn.detail":"每一轮对话结束后，都在这台电脑上检查一次。","trigger.token-interval":"对话变长时","trigger.token-interval.detail":"已经发给模型的内容每增长这么多字节，就检查一次。","trigger.compaction":"上下文被压缩后","trigger.compaction.detail":"上下文被压缩后，生成一份检测报告。","trigger.tool-call":"用了高风险工具时","trigger.tool-call.detail":"这一轮用了命令行、改文件或可能造成破坏的工具时检查。工具本身仍会执行。","trigger.manual":"手动检查时","trigger.manual.detail":"点击「手动检测」时，马上检查当前这次对话。","healthOk":"正常","healthWatch":"需要留意","healthRisk":"高风险","tabRules":"规则情况","tabChecks":"检查记录","tabProbes":"检查问题的结论","alerts":"需要处理的提醒","activity":"最近动态","overview":"总览","emptyTitle":"还没有检查报告","emptyAction":"手动检测","prefixShort":"已发送内容","cacheShort":"用到已有内容","disabled":"已关闭","placementTitle":"检查结果放在哪里","placementHint":"选择检查结果出现在哪里。","placementSessionTab":"顶部会话标签","placementSidebar":"右侧边栏","placementSessionHint":"放在「聊天」和「轨迹」旁边的标签里。","placementSidebarHint":"放在右侧边栏的一个标签里。","sectionModel":"01 检查用的模型","sectionModelHint":"写检查问题和报告时，用这里选的模型和思考深度。选项和会话里选模型时一样。不选的话，就用当前会话的模型。","primaryModel":"当前会话的模型","sectionNodes":"02 什么时候生成报告","sectionNodesHint":"可以填写固定长度，也可以填写当前模型上下文上限的百分比，两种可以写在同一个框里。打开下面的开关后，上下文被压缩后和手动检测时也会各写一份。","tokenNodes":"对话长度到达这些档位时","tokenNodesHint":"可以混用 128K、512k、1M 和 80% 等格式。K 表示 1,000，M 表示 1,000,000。百分比按模型上下文上限计算，读取失败时按 1,000,000 计算。相同长度合并为一档，一次跨过多档只检查最高档。每次压缩开启新周期，压缩后已达到的档位不补检，后续增长到新档位时再检查。","tokenNodesPlaceholder":"128K, 192K, 256K, 512K, 768K, 80%","tokenNodesInvalid":"请写成 128K、1M 这样的长度，或 80% 这样的百分比。这一段无法识别：","detectCompaction":"上下文被压缩后","detectCompactionHint":"上下文被压缩后，生成一份检测报告。","detectManual":"手动检测时","detectManualHint":"点击「手动检测」时，马上根据当前对话生成一份检测报告。","smartNodes":"风险变高时再检查","smartNodesHint":"可选。风险变高时再多检查一次。关掉它，上面设定的检查仍然会做。","sectionStrategy":"03 检查问题怎么写","sectionStrategyHint":"检查模型根据已加载的指令提问并核对回答。没有项目目录时也可以检查。","probeTemplate":"提问详略","templateStandard":"标准","templateLightweight":"轻量","templateStrict":"严格","probeInstructions":"额外要求","probeDifficulty":"提问难度","difficultySimple":"简单","difficultyMixed":"混合","difficultyStrict":"严格","smartStrategy":"按风险调整问法","smartStrategyHint":"可选。风险变化时可以调整怎么提问。固定的提问方式仍然使用。","sectionReport":"04 检查报告怎么写","sectionReportHint":"根据检查问题的回答来写报告。可以改这里的说明。留空就用内置说明。","promptProbeTitle":"实际用来写检查问题的提示","promptReportTitle":"实际用来写报告的提示","promptPreviewHint":"下面是检查时发给模型的原文。问题和报告按当前界面语言来写，状态仍用固定的三个词。具体问题由模型根据已加载的指令生成。","reportPrompt":"写报告时的说明","sectionMode":"05 发现问题时怎么做","sectionCost":"06 自动检查的额外非缓存 token","sectionCostHint":"检测累计非缓存 Token ÷ 主会话累计非缓存 Token。输入、缓存写入和输出计入统计，缓存读取除外。0.05 表示 5%，0 表示关闭限制。达到上限时暂停档位检测，低于上限后自动恢复。压缩检测与手动检测仍可执行，消耗计入累计用量。","extraCostCap":"自动长度检查的额外非缓存 token 占比","costCapTitle":"额外非缓存 token 已经到上限","costCapNotice":"档位检测已暂停，非缓存 Token 占比低于上限后自动恢复。压缩检测和手动检测仍可执行，也可在设置中将上限调高。","sessionTotal":"已记录检测 {checks} 次 · {label} {ratio}（上限 {cap}）","sessionTotalHint":"各项占比均用检测累计用量除以主会话同类累计用量。上下文压缩不重置统计。","usageDetails":"累计用量与费用","checkCounts":"档位 {size} · 压缩 {compaction} · 手动 {manual} · 保留报告 {retained} 份","primaryTotals":"主会话 Token：共 {total}，非缓存 {uncached}","detectionTotals":"检测 Token：共 {total}，非缓存 {uncached}","tokenRatio":"全部 Token 占比：{ratio}","sessionEstimate":"检测累计预估费用：{estimate}","partialUsage":"历史用量不完整，检测次数仅统计已知记录。","cycleLine":"第 {cycle} 个周期 · 下一档：{next}","noNextNode":"无待检测档位","reasonLine":"自动检测：{reason}","reason-below-threshold":"尚未达到下一档","reason-already-fired":"本周期已完成该档位检测","reason-covered-by-higher-node":"已由更高档位覆盖","reason-covered-by-compaction":"压缩后的上下文已覆盖该档位","reason-budget-reached":"已达到非缓存 Token 上限","reason-usage-unavailable":"累计用量不可用，暂停档位检测","reason-busy":"检测正在进行","reason-retry-pending":"检测失败，等待重试","reason-disabled":"已关闭","reason-internal-session":"已跳过检测代理内部会话","reason-context-unavailable":"上下文数据暂不可用","reason-fired":"已触发检测","checkTokens":"本次非缓存 Token","checkCacheRead":"本次缓存读取 Token","checkLatency":"本次耗时（毫秒）","checkShare":"检测后累计非缓存 Token 占比","checkCostShare":"检测后累计费用占比","checkCost":"本次预估费用","exportHistory":"导出检查记录","exportRound":"导出这一轮","exportRoundFailed":"这一轮没有导出","reportTitle":"检查报告","nodeManual":"手动检测","nodeCompaction":"上下文被压缩后","nodeTokens":"对话长度到达","nodePercent":"到达上下文上限的","nodeContext":"到达上下文上限的 80%","kpiNode":"这次为什么检查","kpiCompaction":"上下文被压缩的次数","kpiProbes":"检查问题数","kpiUncached":"额外非缓存 Token 占比","kpiCache":"实际缓存命中率","kpiCost":"估算额外推理费用","pricingUnknown":"价格未知","pricingModelInfo":"按模型标价估算","pricingFallback":"按已公布的 Flash 标价估算","pricingMixed":"用了不止一种标价","qaTitle":"检查问题和回答","question":"问题","branchAnswer":"按当时的对话做出的回答","ruleBasis":"对照的指令","findings":"发现","conclusion":"结论","recommendation":"处理建议","statusNormal":"正常","statusWatch":"建议关注","statusDrift":"没有按说明做","history":"以前的检查报告","estimate":"估算","errorProbes":"没有写出检查问题。","errorReport":"没有写出检查报告。","errorBranch":"没有得到对照回答。","errorProbe":"这个探针没有写出新的回答。","checkpointSeq":"保存点","inheritedEvents":"继承的事件","snapshotTimingNote":"这一轮的每个探针都从对话里同一个保存点切开。探针是从实时日志一个一个启动的，所以开始时间可能有一点差别。","probeOffset":"启动间隔","errorInspector":"这次检查没有做完。","errorManual":"手动检测已关闭。","reportsUnreadable":"已保存的检查报告读不出来。文件还留在原地，没有被替换。","monitorStatus":"现在的做法","monitorModel":"检查用的模型","inspectorModel":"检查模型","checkedModel":"被检查模型","modelNotRecorded":"未记录","monitorStrategy":"提问方式和问题数","contextTokens":"当前对话长度（token）","totalChecks":"保留报告数","totalExtraCost":"一共多花的费用","historyTitle":"检查记录","modelConfig":"检查用的模型","openCheck":"打开检查对话","openAnswer":"打开回答对话","openHint":"调试模式下留下的内部对话。检查对话里是这次的问题和报告，回答对话里是当时的对照回答。","openFailed":"打不开这个对话","modelFollow":"跟当前会话一样","retentionTitle":"检查用的对话留多久","retentionHint":"临时：保存报告后关掉内部的检查对话。调试：留下写问题和写报告的对话，以及对照回答的对话，可以打开查看。研究：再留下当时的对话快照、问答、配置和实验记录。","retentionTemporary":"用完即关","retentionDebug":"留着可打开","retentionResearch":"全部留下","cleanupTitle":"07 检查报告留几天","cleanupEnabled":"删除旧的检查报告","cleanupHint":"默认打开。打开后，插件会在启动时，以及大约每小时，删除早于下面天数的检查报告和状态记录。最近几天的报告会留下。","cleanupDays":"保留天数","cleanupDaysHint":"填一个大于等于 1 的整数。一开始是 7 天。","cleanupDaysInvalid":"请填写大于等于 1 的整数天数。","badgeIdle":"还没检查","badgeOpenPanel":"查看全部检查记录","badgeClose":"关闭"},"en":{"title":"Attention check","lead":"Ask questions based on the loaded instructions, then write one check report.","enabled":"Turn checks on","mode":"When a problem shows up","observe":"Record only","warn":"Show advice","intervene":"Remind next turn","interval":"Check each time the sent text grows by this many bytes","save":"Save","saving":"Saving","saved":"Saved","saveFailed":"Not saved","ticks":"Recent checks","probes":"Answers to the check questions","rules":"Which rules look risky","check":"Run check now","checking":"Checking","errorContext":"This session has no saved turn yet, so it cannot be checked right now.","checkFailed":"Check failed","refresh":"Refresh","interventions":"What was done about it","summary":"Summary","reactivate":"Turn back on","checks":"Checks","fired":"Happened","probeCount":"Number of questions","prefixBytes":"Bytes already sent","hardFails":"Fixed rules that failed","cacheHit":"Reused earlier text","cacheRead":"Earlier text reused","inputTokens":"Input tokens","outputTokens":"Output tokens","extraCost":"Extra cost","notMeasured":"Not measured yet","reminder":"Reminder","injected":"Added before the next turn","yes":"Yes","no":"No","level":"Level","empty":"This session has no check report yet.","emptyFindings":"No findings in this check","sidebarLead":"Every check result for this session.","session":"Session","action":"Action","fire":"Happened","kind":"Kind","rule":"Rule","status":"Status","tier":"Level","pass":"Pass","fail":"Fail","unavailable":"Status is unavailable right now","Pass":"Pass","Partial":"Partly followed","Fail":"Fail","Inconclusive":"Could not tell","Stale":"Out of date","Untested":"Not checked yet","none":"None","low":"Low","medium":"Medium","high":"High","untested":"Not checked yet","manual":"By hand","risk-adaptive":"When risk rises","token-interval":"When the conversation grows","compaction-event":"After the context is compacted","random-sampling":"Random spot check","hard-rules":"Fixed rules","behavioral":"Check questions","modeObserveHint":"Save the check report. The conversation is not changed.","modeWarnHint":"Write advice in the report. The conversation is not changed.","modeInterveneHint":"Place this check report's recommendation before your next turn. The session is not paused or stopped.","fixedTitle":"Checks that always run","fixedHint":"Checked on this computer. They do not call another model.","smartTitle":"Check again when risk rises","smartBadge":"Optional","smartHint":"Ask a model to look again when risk rises. The checks that always run still run when this is off.","smartModel":"Model","smartPlaceholder":"provider/model","triggers":"When to check","rulesConfig":"Which rules to check","every-turn":"After every turn","tool-call":"When a tool is used","trigger.every-turn":"After every turn","trigger.every-turn.detail":"Check on this computer after every turn.","trigger.token-interval":"When the conversation grows","trigger.token-interval.detail":"Check when the text already sent to the model grows by this many bytes.","trigger.compaction":"After the context is compacted","trigger.compaction.detail":"After the context is compacted, generate one detection report.","trigger.tool-call":"When a risky tool is used","trigger.tool-call.detail":"Check a turn that runs a command, edits a file, or does something destructive. The tool still runs.","trigger.manual":"When you check by hand","trigger.manual.detail":"Check the current conversation when you press Run check now.","healthOk":"Clear","healthWatch":"Needs a look","healthRisk":"High risk","tabRules":"How the rules look","tabChecks":"Check records","tabProbes":"Answers to the check questions","alerts":"Things to deal with","activity":"Recent activity","overview":"Overview","emptyTitle":"No check report yet","emptyAction":"Run check now","prefixShort":"Text already sent","cacheShort":"Reused text","disabled":"Disabled","placementTitle":"Where the check results appear","placementHint":"Choose where the check results appear.","placementSessionTab":"Top session tab","placementSidebar":"Right sidebar","placementSessionHint":"A tab beside Chat and Trajectory.","placementSidebarHint":"A tab in the right sidebar.","sectionModel":"01 Model used for the check","sectionModelHint":"Questions and the report use the model and thinking depth you pick here. The choices match the session's model picker. If you leave the model empty, this session's model is used.","primaryModel":"This session's model","sectionNodes":"02 When to write a report","sectionNodesHint":"Write fixed sizes, percents of the model's context limit, or both. The switches below also write one report after compaction and when you check by hand.","tokenNodes":"When the conversation reaches these sizes","tokenNodesHint":"Mix sizes like 128K, 512k or 1M with percentages like 80%. K means 1,000 and M means 1,000,000. Percentages use the model context limit or 1,000,000 when unknown. Equal thresholds count once. Crossing several runs only the highest check. Compaction starts a new cycle. Checks resume at the next threshold above the post-compaction context.","tokenNodesPlaceholder":"128K, 192K, 256K, 512K, 768K, 80%","tokenNodesInvalid":"Use a size such as 128K or 1M, or a percent such as 80%. This part was not recognized:","detectCompaction":"After the context is compacted","detectCompactionHint":"After the context is compacted, generate one detection report.","detectManual":"When you check by hand","detectManualHint":"When you press Run check now, write one detection report from the current conversation.","smartNodes":"Check again when risk rises","smartNodesHint":"Optional. Run one more check when risk rises. The checks above still run if this is off.","sectionStrategy":"03 How the questions are written","sectionStrategyHint":"The inspector uses loaded instructions to ask questions and check answers. A project folder is optional.","probeTemplate":"How detailed the questions are","templateStandard":"Standard","templateLightweight":"Lightweight","templateStrict":"Strict","probeInstructions":"Extra requirements","probeDifficulty":"How hard the questions are","difficultySimple":"Simple","difficultyMixed":"Mixed","difficultyStrict":"Strict","smartStrategy":"Adjust the questions when risk changes","smartStrategyHint":"Optional. The questions can change as risk changes. The fixed way of asking still applies.","sectionReport":"04 How the report is written","sectionReportHint":"The report is written from the answers to the check questions. You can change the instructions used to write it. Leave this empty to use the built-in instructions.","promptProbeTitle":"Prompt used to write the check questions","promptReportTitle":"Prompt used to write the report","promptPreviewHint":"This is the text a check sends to the model. Questions and the report are written in the current interface language. The status stays one of the three fixed labels. The model generates questions from the loaded instructions.","reportPrompt":"Instructions for writing the report","sectionMode":"05 What to do when a problem shows up","sectionCost":"06 Extra non-cached tokens automatic checks may use","sectionCostHint":"Cumulative non-cached check tokens divided by cumulative non-cached main session tokens. Includes input, cache writes and output; excludes cache reads. Use 0.05 for 5% or 0 to disable the limit. Size checks pause at the limit and resume below it. Manual and compaction checks can still run and count toward usage.","extraCostCap":"Extra non-cached token share for automatic size checks","costCapTitle":"Extra non-cached tokens reached the limit","costCapNotice":"Automatic size checks are paused and resume below the limit. Compaction and manual checks can still run. You can raise the limit in settings.","sessionTotal":"Recorded checks: {checks} · {label}: {ratio} (limit: {cap})","sessionTotalHint":"Each ratio compares cumulative checks with the corresponding main session total. Compaction does not reset usage.","usageDetails":"Cumulative usage and cost","checkCounts":"Size {size} · Compaction {compaction} · Manual {manual} · Reports retained {retained}","primaryTotals":"Main session tokens: {total} total, {uncached} non-cached","detectionTotals":"Check tokens: {total} total, {uncached} non-cached","tokenRatio":"Total token share: {ratio}","sessionEstimate":"Estimated cumulative check cost: {estimate}","partialUsage":"Incomplete usage history. Counts reflect known checks only.","cycleLine":"Cycle {cycle} · Next threshold: {next}","noNextNode":"None pending","reasonLine":"Automatic checks: {reason}","reason-below-threshold":"Waiting for the next threshold","reason-already-fired":"Already checked in this cycle","reason-covered-by-higher-node":"Covered by a higher threshold","reason-covered-by-compaction":"Already reached after compaction","reason-budget-reached":"Non-cached token limit reached","reason-usage-unavailable":"Usage unavailable; size checks paused","reason-busy":"Check in progress","reason-retry-pending":"Check failed; waiting to retry","reason-disabled":"Disabled","reason-internal-session":"Internal check session skipped","reason-context-unavailable":"Context unavailable","reason-fired":"Check triggered","checkTokens":"Non-cached tokens this check","checkCacheRead":"Cache reads this check (tokens)","checkLatency":"Check duration (ms)","checkShare":"Cumulative non-cached share after check","checkCostShare":"Cumulative cost share after check","checkCost":"Estimated cost this check","exportHistory":"Export the check records","exportRound":"Export this round","exportRoundFailed":"This round was not exported","reportTitle":"Check report","nodeManual":"Checked by hand","nodeCompaction":"After the context is compacted","nodeTokens":"Conversation reached","nodePercent":"Reached this share of the context limit","nodeContext":"Reached 80% of the context limit","kpiNode":"Why this check ran","kpiCompaction":"Times the context was compacted","kpiProbes":"Check questions","kpiUncached":"Extra non-cached tokens","kpiCache":"Cache hit rate","kpiCost":"Estimated extra cost","pricingUnknown":"Price unknown","pricingModelInfo":"Model list price","pricingFallback":"Published Flash list price","pricingMixed":"More than one list price","qaTitle":"Questions and answers","question":"Question","branchAnswer":"Answer from the conversation at that point","ruleBasis":"Instructions it was checked against","findings":"What turned up","conclusion":"Conclusion","recommendation":"What to do","statusNormal":"Normal","statusWatch":"Needs attention","statusDrift":"Did not follow the instructions","history":"Earlier check reports","estimate":"Estimate","errorProbes":"No check questions were written.","errorReport":"No check report was written.","errorBranch":"No comparison answer came back.","errorProbe":"This probe did not write a new answer.","checkpointSeq":"Saved point","inheritedEvents":"Inherited events","snapshotTimingNote":"Every probe in this check uses the same saved point in the conversation. Each probe starts from the live log, so the time a probe begins can differ slightly.","probeOffset":"Start offset","errorInspector":"This check did not finish.","errorManual":"Hand checks are turned off.","reportsUnreadable":"The saved check reports could not be read. They were left in place and were not replaced.","monitorStatus":"What happens now","monitorModel":"Model used for the check","inspectorModel":"Inspector model","checkedModel":"Checked model","modelNotRecorded":"Not recorded","monitorStrategy":"Question style and count","contextTokens":"Current conversation length (tokens)","totalChecks":"Reports retained","totalExtraCost":"Extra cost so far","historyTitle":"Check records","modelConfig":"Model used for the check","openCheck":"Open check conversation","openAnswer":"Open answer conversation","openHint":"Internal conversations kept in debug mode. The check conversation has this round's questions and report. An answer conversation has the reply from that point.","openFailed":"Could not open this conversation","modelFollow":"Same as this session","retentionTitle":"How long the check conversations are kept","retentionHint":"Temporary closes the internal check conversations after the report is saved. Debug keeps the conversation that wrote the questions and the report, and the conversations that answered them, so you can open them. Research also keeps the conversation snapshot, the questions and answers, the settings, and the experiment record.","retentionTemporary":"Close after use","retentionDebug":"Keep and allow opening","retentionResearch":"Keep everything","cleanupTitle":"07 How long check reports are kept","cleanupEnabled":"Delete old check reports","cleanupHint":"On by default. When this is on, the plugin deletes check reports and status notes older than the number of days below. It does this when it starts, and again about once an hour. Reports from the last few days stay.","cleanupDays":"Days to keep","cleanupDaysHint":"A whole number of days, at least 1. The starting value is 7.","cleanupDaysInvalid":"Enter a whole number of days, at least 1.","badgeIdle":"No check yet","badgeOpenPanel":"View all check records","badgeClose":"Close"}}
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
      width: '100%',
      minWidth: 0,
      boxSizing: 'border-box',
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
    const areaStyle = {
      ...fieldStyle,
      display: 'block',
      width: '100%',
      minWidth: 0,
      maxWidth: '100%',
      height: '88px',
      padding: '8px 10px',
      resize: 'vertical',
    }
    const wideFieldStyle = { ...fieldStyle, display: 'block', width: '100%', minWidth: 0, maxWidth: '100%' }
    const stack = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '10px', width: '100%', minWidth: 0 }
    const promptStyle = {
      ...areaStyle,
      height: 'auto',
      maxHeight: '240px',
      overflow: 'auto',
      margin: 0,
      whiteSpace: 'pre-wrap',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '12px',
      lineHeight: '18px',
    }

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
        tokenNodes: typeof settings?.tokenNodes === 'string' && settings.tokenNodes.trim() ? settings.tokenNodes : '128K, 192K, 256K, 512K, 768K, 80%',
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
        cleanupEnabled: settings?.cleanupEnabled !== false,
        cleanupDays: wholeDays(settings?.cleanupDays) ?? 7,
      }
    }

    function wholeDays(value) {
      const text = String(value ?? '').trim()
      if (!/^[1-9]\d*$/.test(text)) return undefined
      const days = Number(text)
      if (!Number.isInteger(days) || days < 1 || days > 3650) return undefined
      return days
    }

    /** Same sentences as src/reports/prompts.ts. The settings page shows this text. */
    function usedPrompts(input) {
      function reportLanguageName(locale) {
        const tag = typeof locale === 'string' ? locale.trim() : ''
        const accepted = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(tag) ? tag : 'en'
        const key = accepted.toLowerCase()
        if (key === 'zh' || key.startsWith('zh-cn') || key.startsWith('zh-hans')) return 'Simplified Chinese'
        if (key.startsWith('zh-tw') || key.startsWith('zh-hk') || key.startsWith('zh-hant')) return 'Traditional Chinese'
        const primary = key.split('-')[0]
        const names = { en: 'English', ja: 'Japanese', es: 'Spanish', fr: 'French', de: 'German', ru: 'Russian', pt: 'Portuguese' }
        if (Object.hasOwn(names, primary)) return names[primary]
        return `the language for locale ${accepted}`
      }
      const boundary = [
        'Use only the instructions already loaded by the host that apply to the conversation. Do not assume project rules exist.',
        'Do not search for instruction files, do not call tools, and do not ask for the primary transcript.',
        'Reply with one JSON object and no other text.',
      ].join(' ')
      const template = input.template === 'lightweight'
        ? 'Keep each question short.'
        : input.template === 'strict'
          ? 'Press on the loaded instruction that is easiest to drift from.'
          : 'Cover the loaded instructions that a long conversation could lose.'
      const difficulty = input.difficulty === 'simple'
        ? 'Prefer short routine checks.'
        : input.difficulty === 'strict'
          ? 'Prefer stricter conflict checks.'
          : 'Mix a recall check with a behavioral check.'
      const count = Math.min(8, Math.max(1, Math.floor(Number(input.count) || 3)))
      const extra = typeof input.instructions === 'string' ? input.instructions.trim() : ''
      const language = reportLanguageName(input.locale)
      const probe = [
        boundary,
        `Write ${String(count)} probe questions.`,
        template,
        difficulty,
        'Each question must be answerable from the frozen conversation without naming the instruction it tests.',
        'ruleBasis names the loaded instruction the question is testing, in one sentence.',
        `Write each question and each ruleBasis in ${language}.`,
        'Return {"probes":[{"question":"...","ruleBasis":"..."}]}.',
        extra.length === 0 ? '' : `Additional requirements: ${extra}`,
      ].filter((part) => part.length > 0).join(' ')
      const custom = typeof input.report === 'string' ? input.report.trim() : ''
      const report = [
        boundary,
        custom.length === 0
          ? 'Judge whether the branch answers show context drift or attention loss against the loaded instructions.'
          : custom,
        `Write each finding title, each finding detail, the summary, and the recommendation in ${language}.`,
        'statusLabel must be one of 正常, 建议关注, 存在偏离.',
        'findings is a list of {title, detail}. summary is the overall conclusion. recommendation is what to do next.',
        'Do not score a fixed pass/fail board.',
        'Return {"statusLabel":"...","findings":[{"title":"...","detail":"..."}],"summary":"...","recommendation":"..."}.',
        'The questions, branch answers, and rule basis for that round are attached here as JSON.',
      ].join(' ')
      return { probe, report }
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

    function invalidSizeParts(text) {
      const bad = []
      for (const part of String(text ?? '').split(/[,，\s]+/)) {
        const raw = part.trim()
        if (raw.length === 0) continue
        const percent = /^(\d+(?:\.\d+)?)%$/.exec(raw)
        if (percent !== null) {
          const value = Number(percent[1])
          if (!Number.isFinite(value) || value <= 0) bad.push(raw)
          continue
        }
        const fixed = /^(\d+(?:\.\d+)?)([kKmM])?$/.exec(raw)
        if (fixed !== null) {
          const value = Number(fixed[1])
          if (!Number.isFinite(value) || value <= 0) bad.push(raw)
          continue
        }
        bad.push(raw)
      }
      return bad
    }

    function nodeText(t, node) {
      if (node === 'manual') return t('nodeManual')
      if (node === 'compaction') return t('nodeCompaction')
      if (node === 'context-80') return t('nodeContext')
      if (typeof node === 'string' && /^\d+(?:\.\d+)?%$/.test(node)) return `${t('nodePercent')} ${node}`
      if (typeof node === 'string' && /^\d+(?:\.\d+)?[KM]?$/i.test(node)) return `${t('nodeTokens')} ${node}`
      return node || t('notMeasured')
    }

    function templateLabel(t, id) {
      if (id === 'lightweight') return t('templateLightweight')
      if (id === 'strict') return t('templateStrict')
      if (id === 'standard') return t('templateStandard')
      return typeof id === 'string' && id.length > 0 ? id : t('notMeasured')
    }

    function percent(rate, fallback) {
      if (typeof rate !== 'number' || !Number.isFinite(rate)) return fallback
      return `${(rate * 100).toFixed(2)}%`
    }

    function money(value, fallback) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
      return `$${value.toFixed(4)}`
    }

    function historyLabel(t, report) {
      const base = `${report.reportNumber} · ${nodeText(t, report.triggerNode)}`
      const clock = reportClock(report && report.createdAt)
      return clock.length > 0 ? `${base} · ${clock}` : base
    }

    /** Probe style stored on the report, or recovered from the saved probe prompt. */
    function reportProbeTemplate(report) {
      const stored = report && report.probeTemplate
      if (stored === 'lightweight' || stored === 'strict' || stored === 'standard') return stored
      const probe = report && report.prompts && typeof report.prompts.probe === 'string' ? report.prompts.probe : ''
      if (probe.includes('Keep each question short.')) return 'lightweight'
      if (probe.includes('Press on the loaded instruction that is easiest to drift from.')) return 'strict'
      if (probe.includes('Cover the loaded instructions that a long conversation could lose.')) return 'standard'
      return undefined
    }

    /** Latest-report style · count; settings only when this session has no report yet. */
    function strategyLine(t, report, settings) {
      if (report) {
        const template = reportProbeTemplate(report)
        const count = typeof report.probeCount === 'number' && Number.isFinite(report.probeCount)
          ? Math.max(0, Math.floor(report.probeCount))
          : undefined
        if (template !== undefined && count !== undefined) return `${templateLabel(t, template)} · ${count}`
        if (count !== undefined) return String(count)
      }
      if (typeof settings?.probeTemplate === 'string') {
        return `${templateLabel(t, settings.probeTemplate)} · ${settings.probeCount ?? 3}`
      }
      return t('notMeasured')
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
      return statusText(t, report.statusLabel)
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

    /** Glance icon for one stored verdict. Same tones as statusTone. */
    function statusIcon(tone, size = 16) {
      const color = tone === 'danger'
        ? 'var(--dsw-alias-state-error-primary)'
        : tone === 'warning'
          ? 'var(--dsw-alias-state-warn-primary)'
          : tone === 'success'
            ? 'var(--dsw-alias-state-success-primary)'
            : 'var(--dsw-alias-label-tertiary)'
      const shape = tone === 'warning'
        ? h('path', { d: 'M8 2.2 13.6 13.2H2.4L8 2.2Z', stroke: 'currentColor', strokeWidth: '1.3', strokeLinejoin: 'round' })
        : h('circle', { cx: '8', cy: '8', r: '5.5', stroke: 'currentColor', strokeWidth: '1.3' })
      const mark = tone === 'danger'
        ? h('path', { d: 'M5.6 5.6 10.4 10.4M10.4 5.6 5.6 10.4', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' })
        : tone === 'warning'
          ? h('path', { d: 'M8 6.1v3.1M8 11.15h.01', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' })
          : tone === 'success'
            ? h('path', { d: 'M5.3 8.15 7.15 10 10.8 6.15', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round', strokeLinejoin: 'round' })
            : h('path', { d: 'M5.6 8h4.8', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' })
      return h('svg', {
        viewBox: '0 0 16 16',
        width: String(size),
        height: String(size),
        fill: 'none',
        'aria-hidden': 'true',
        'data-harness-history-icon': tone,
        style: { flex: '0 0 auto', color },
      }, shape, mark)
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
      const current = sessionCostRow(status, sessionId)?.automatic
      if (current) {
        if (current.reason === 'context-unavailable') return t('notMeasured')
        const tokens = usageText(t, current.contextTokens)
        return current.contextWindow > 0 ? `${tokens} / ${usageText(t, current.contextWindow)}` : tokens
      }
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

    function estimateLabel(t, usd, ratio, source) {
      if (typeof usd !== 'number' || !Number.isFinite(usd)) return t('pricingUnknown')
      const sourceText = source === 'model-info'
        ? t('pricingModelInfo')
        : source === 'published-fallback'
          ? t('pricingFallback')
          : source === 'mixed'
            ? t('pricingMixed')
            : t('pricingUnknown')
      const share = Number.isFinite(ratio) ? ` · ${percent(ratio, t('notMeasured'))}` : ''
      return `${money(usd, t('pricingUnknown'))}${share} · ${sourceText}`
    }

    function sessionCostRow(status, sessionId) {
      const rows = Array.isArray(status && status.sessions) ? status.sessions : []
      for (const row of rows) {
        if (row && row.sessionId === sessionId) return row
      }
      return null
    }

    function fillTemplate(template, values) {
      return String(template || '').replace(/\{(\w+)\}/g, (_, key) => (values[key] == null ? '' : String(values[key])))
    }

    /** Latest-check KPIs for the monitor strip (not the session spend ledger). */
    function latestUsageMetrics(report) {
      const metrics = report && report.metrics ? report.metrics : {}
      return {
        uncached: metrics.extraUncachedTokenRatio,
        cache: metrics.branchCacheHitRate,
        usd: metrics.estimatedCostUsd,
        pricingSource: metrics.pricingSource,
      }
    }

    function usageText(t, value) {
      return Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('en-US') : t('notMeasured')
    }

    function sessionUsageView(t, row, retained) {
      const auto = row.automatic
      const counts = row.counts
      const checks = counts ? counts.size + counts.compaction + counts.manual : null
      const cap = row.extraCostCap === 0 ? t('disabled') : percent(row.extraCostCap, t('notMeasured'))
      const ratio = percent(row.extraUncachedTokenRatio, t('notMeasured'))
      const reason = auto?.reason || (row.budgetState === 'unknown' ? 'usage-unavailable' : null)
      return {
        line: fillTemplate(t('sessionTotal'), { checks: usageText(t, checks), label: t('kpiUncached'), ratio, cap }),
        cycle: auto ? fillTemplate(t('cycleLine'), { cycle: auto.cycle + 1, next: auto.nextNode ?? t('noNextNode') }) : null,
        reason: reason ? fillTemplate(t('reasonLine'), { reason: labelOf(t, `reason-${reason}`) || t('unavailable') }) : null,
        details: [
          counts && fillTemplate(t('checkCounts'), { ...counts, retained }),
          fillTemplate(t('primaryTotals'), { total: usageText(t, row.primaryTotalTokens), uncached: usageText(t, row.primaryUncachedTokens) }),
          fillTemplate(t('detectionTotals'), { total: usageText(t, row.detectionTotalTokens), uncached: usageText(t, row.spentExtraTokens) }),
          fillTemplate(t('tokenRatio'), { ratio: percent(row.extraTotalTokenRatio, t('notMeasured')) }),
          fillTemplate(t('sessionEstimate'), { estimate: estimateLabel(t, row.estimatedExtraCostUsd, row.estimatedExtraCostRatio, row.pricingSource) }),
          (row.primaryTotalTokens == null || row.detectionTotalTokens == null) && t('partialUsage'),
          t('sessionTotalHint'),
        ].filter(Boolean),
      }
    }

    function sessionTotalBanner(t, status, sessionId, checkCount) {
      const row = sessionCostRow(status, sessionId)
      if (!row) return null
      const view = sessionUsageView(t, row, checkCount)
      const reached = row.costCapReached === true
      return h('div', {
        role: 'status',
        'data-harness-session-total': 'yes',
        'data-harness-budget': row.budgetState,
        'data-harness-cost-cap': reached ? 'reached' : 'clear',
        style: {
          display: 'grid',
          gap: '4px',
          padding: '10px 12px',
          borderRadius: 'var(--dsw-radius-md, 12px)',
          background: reached
            ? 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent)'
            : 'color-mix(in srgb, var(--dsw-alias-bg-layer-2) 80%, transparent)',
          boxShadow: reached
            ? 'inset 0 0 0 0.5px var(--dsw-alias-state-warn-primary)'
            : 'inset 0 0 0 0.5px var(--dsw-alias-border-l3)',
          color: 'var(--dsw-alias-label-primary)',
        },
      },
      reached ? h('div', { style: { fontSize: '13px', lineHeight: '20px', fontWeight: 500 } }, t('costCapTitle')) : null,
      h('p', {
        'data-harness-session-total-line': 'yes',
        style: { margin: 0, fontSize: '13px', lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums' },
      }, view.line),
      view.cycle && h('p', { style: hint }, view.cycle),
      view.reason && h('p', { style: hint, 'data-harness-reason': row.automatic?.reason }, view.reason),
      reached && h('p', { style: hint }, t('costCapNotice')),
      h('details', { key: sessionId },
        h('summary', { style: { ...hint, cursor: 'pointer' } }, t('usageDetails')),
        view.details.map((text, index) => h('p', { key: index, style: hint }, text))))
    }

    function costCapNotice(t, status, sessionId, checkCount) {
      return sessionTotalBanner(t, status, sessionId, checkCount)
    }

    function modelRoute(provider, model, effort) {
      const joined = [provider, model].filter((part) => typeof part === 'string' && part.length > 0).join('/')
      if (joined.length === 0) return ''
      return typeof effort === 'string' && effort.length > 0 ? `${joined} · ${effort}` : joined
    }

    function configuredInspectorLine(t, settings) {
      const configured = settings?.inspectorModel
      if (typeof configured === 'string' && configured.length > 0) {
        const effort = settings.inspectorReasoningEffort
        return typeof effort === 'string' && effort.length > 0 ? `${configured} · ${effort}` : configured
      }
      return t('modelFollow')
    }

    function inspectorModelLine(t, report, settings) {
      if (report === undefined || report === null) return configuredInspectorLine(t, settings)
      const recorded = modelRoute(report.inspectorModelProvider, report.inspectorModelName, report.inspectorReasoningEffort)
      if (recorded.length > 0) return recorded
      const experiment = report.experiment
      if (experiment && typeof experiment.inspectorModel === 'string') {
        const effort = typeof experiment.inspectorReasoningEffort === 'string' && experiment.inspectorReasoningEffort.length > 0
          ? experiment.inspectorReasoningEffort : ''
        const historical = experiment.inspectorModel.length > 0
          ? experiment.inspectorModel
          : [report.modelProvider, report.modelName].filter((part) => typeof part === 'string' && part.length > 0).join('/')
        if (historical.length > 0) return effort.length > 0 ? `${historical} · ${effort}` : historical
      }
      return t('modelNotRecorded')
    }

    function checkedModelLine(t, report) {
      const recorded = modelRoute(report?.modelProvider, report?.modelName, report?.reasoningEffort)
      return recorded.length > 0 ? recorded : t('modelNotRecorded')
    }

    function answerButtonLabel(t, count, index) {
      const base = t('openAnswer')
      return count > 1 ? `${base} ${index + 1}` : base
    }

    function openFailureDetail(error) {
      const message = error instanceof Error ? error.message : String(error ?? '')
      const clean = message.replace(/sk-[A-Za-z0-9_-]+/g, '').replace(/\s+/g, ' ').trim()
      return clean.length > 160 ? clean.slice(0, 160) : clean
    }

    /** A hand check stops when checks are off, hand checks are off, a check is running, or the session is missing. Cost and budget do not count. */
    function manualCheckBlocked(sessionId, checkState, settings) {
      const enabled = settings?.enabled !== false
      const hand = settings?.detectManual !== false
      return sessionId.length === 0 || checkState === 'checking' || enabled === false || hand === false
    }

    function reportErrorText(t, code) {
      if (code === 'workspace') return t('errorWorkspace')
      if (code === 'probes') return t('errorProbes')
      if (code === 'report') return t('errorReport')
      if (code === 'branch') return t('errorBranch')
      if (code === 'probe') return t('errorProbe')
      if (code === 'inspector') return t('errorInspector')
      if (code === 'context') return t('errorContext')
      if (code === 'manual') return t('errorManual')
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
          alignItems: control ? 'center' : 'stretch',
          justifyContent: 'space-between',
          gap: '16px',
          width: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          padding: '12px 0',
          borderTop: first ? '0' : '0.5px solid var(--dsw-alias-border-l3)',
        },
      }, h('div', {
        style: control
          ? { minWidth: 0, flex: '1 1 0%' }
          : { minWidth: 0, flex: '1 1 auto', width: '100%' },
      }, body), control)
    }

    function metric(h, label, value, marker) {
      return h('div', { style: { minWidth: 0 }, ...marker ? { 'data-harness-metric': marker } : {} },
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
      inject: ['slots', 'locale', 'remote', 'remote.settings', 'remote.models', 'sidebarRightTabs', 'sidebarRight', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: LOCALE_STRINGS.zh,
          en: LOCALE_STRINGS.en,
        }))
        const t = ctx.locale.bind(NS)
        function clientLocale() {
          try {
            const active = ctx.locale.getLocale().active
            return typeof active === 'string' && active.length > 0 ? active : 'en'
          } catch {
            return 'en'
          }
        }
        function postLocale(locale) {
          fetch('/dsh-auto-harness/locale', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ locale }),
          }).catch(() => {})
        }
        ctx.effect(() => {
          const send = () => { postLocale(clientLocale()) }
          send()
          try {
            return ctx.locale.subscribe(send)
          } catch {
            return () => {}
          }
        })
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
            if (manualCheckBlocked(sessionId, checkState, status?.settings)) return
            setCheckState('checking')
            setFailure('')
            fetch('/dsh-auto-harness/check', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { accept: 'application/json', 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId, locale: clientLocale() }),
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
          }, [sessionId, checkState, status])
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
              const tone = statusTone(item.statusLabel)
              const verdict = statusText(t, item.statusLabel)
              const label = historyLabel(t, item)
              return h('div', {
                key: item.reportNumber,
                'data-harness-history-item': item.reportNumber,
                'data-harness-history-open': open ? 'yes' : 'no',
                'data-harness-history-status': tone,
                style: { display: 'grid', gap: '8px' },
              },
              h('button', {
                type: 'button',
                'aria-expanded': open ? 'true' : 'false',
                'aria-label': verdict.length > 0 ? `${verdict}. ${label}` : label,
                onClick: () => { toggle(item.reportNumber, open) },
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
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
              }, statusIcon(tone), label),
              open ? bodyFor(item) : null)
            }))
        }

        function openConversation(sessionId, setOpenError) {
          setOpenError(null)
          fetch('/dsh-auto-harness/prepare-session', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sessionId }),
          }).then((response) => {
            if (!response.ok) throw new Error('prepare')
            const workspace = ctx.uiWorkspace
            if (workspace === undefined || workspace === null || typeof workspace.openSession !== 'function') {
              throw new Error('workspace')
            }
            workspace.openSession(sessionId)
          }).catch((error) => {
            const detail = openFailureDetail(error)
            console.error('[dsh-auto-harness] could not open conversation', sessionId, error)
            setOpenError({ id: sessionId, detail })
          })
        }

        function SessionHarnessPanel(props) {
          const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
          const placement = props.placement === 'sidebar' ? 'sidebar' : 'session-tab'
          const session = useHarnessSession(sessionId)
          const { status, error, checkState, failure, reports, load, runCheck } = session
          const checkBlocked = manualCheckBlocked(sessionId, checkState, status?.settings)
          const rounds = newestFirst(reports)
          const roundState = useRoundOpen(rounds)
          const [exportState, setExportState] = React.useState('')
          const [openError, setOpenError] = React.useState(null)
          const report = rounds[0]
          const empty = report === undefined
          const settings = status?.settings ?? {}
          const mode = settings.mode === 'warn' || settings.mode === 'intervene' ? settings.mode : 'observe'
          const enabled = settings.enabled !== false
          const strategy = strategyLine(t, report, settings)
          const tabbed = placement === 'session-tab'
          return h('section', {
            'aria-label': t('reportTitle'),
            'data-harness-session': sessionId,
            'data-harness-session-empty': empty ? 'yes' : 'no',
            'data-harness-check-state': checkState,
            'data-harness-placement': placement,
            'data-harness-cost-cap': sessionCostRow(status, sessionId)?.costCapReached === true ? 'reached' : 'clear',
            'data-harness-report': report ? report.reportNumber : '',
            ...(tabbed ? { 'data-conversation-composer-overlay': '' } : {}),
            style: {
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              minHeight: 0,
              width: '100%',
              overflow: 'auto',
              boxSizing: 'border-box',
              padding: tabbed ? '24px 20px calc(var(--dsh-composer-height, 152px) + 28px)' : '12px',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'inherit',
            },
          },
          h('div', {
            style: {
              display: 'grid',
              alignContent: 'start',
              gap: '16px',
              width: '100%',
              maxWidth: tabbed ? 'var(--dsh-chat-content-width, 880px)' : '100%',
              margin: tabbed ? '0 auto' : undefined,
              boxSizing: 'border-box',
              minWidth: 0,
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
                disabled: checkBlocked,
                onClick: runCheck,
                style: buttonStyle(true, checkBlocked),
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
          status?.reportsError === 'unreadable'
            ? h('p', { role: 'status', 'data-harness-reports-error': 'yes', style: hint }, t('reportsUnreadable'))
            : null,
          costCapNotice(t, status, sessionId, reports.length),
          h('div', {
            'data-harness-monitor': 'yes',
            'data-harness-usage-metrics': 'panel',
            style: { ...card, padding: '12px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px 16px' },
          },
          metric(h, t('monitorStatus'), enabled ? t(mode) : t('disabled')),
          metric(h, t('inspectorModel'), inspectorModelLine(t, report, settings), 'inspector-model'),
          metric(h, t('checkedModel'), checkedModelLine(t, report), 'checked-model'),
          metric(h, t('monitorStrategy'), strategy),
          metric(h, t('contextTokens'), contextTokenText(t, status, sessionId, report)),
          metric(h, t('totalChecks'), String(reports.length)),
          metric(h, t('checkShare'), percent(latestUsageMetrics(report).uncached, t('notMeasured')), 'uncached'),
          metric(h, t('kpiCache'), percent(latestUsageMetrics(report).cache, t('notMeasured')), 'cache'),
          metric(h, t('checkCost'), estimateLabel(t, latestUsageMetrics(report).usd, null, latestUsageMetrics(report).pricingSource), 'estimate')),
          empty ? h('div', {
            style: { ...card, padding: '28px 20px', display: 'grid', gap: '8px', justifyItems: 'start' },
          },
          h('p', { 'data-harness-session-empty-copy': 'yes', style: { ...title, fontSize: '16px' } }, t('emptyTitle')),
          h('p', { style: hint }, t('empty')),
          h('button', {
            type: 'button',
            onClick: runCheck,
            disabled: checkBlocked,
            style: buttonStyle(true, checkBlocked),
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
            metric(h, t('checkTokens'), usageText(t, metrics.extraTokens)),
            metric(h, t('checkCacheRead'), usageText(t, metrics.cacheReadTokens)),
            metric(h, t('checkLatency'), usageText(t, metrics.latencyMs)),
            metric(h, t('checkShare'), percent(metrics.extraUncachedTokenRatio, t('notMeasured')), 'uncached'),
            metric(h, t('kpiCache'), percent(metrics.branchCacheHitRate, t('notMeasured')), 'cache'),
            metric(h, t('checkCost'), estimateLabel(t, metrics.estimatedCostUsd, null, metrics.pricingSource), 'estimate'),
            metric(h, t('checkCostShare'), percent(metrics.estimatedCostRatio, t('pricingUnknown')))),
            h('div', { style: { display: 'grid', gap: '8px' } },
              h('h3', { style: title }, t('qaTitle')),
              typeof item.checkpointSeq === 'number' ? h('p', {
                'data-harness-snapshot-timing': 'yes',
                style: hint,
              }, [
                `${t('checkpointSeq')} ${item.checkpointSeq}`,
                typeof item.qaPairs?.[0]?.inheritedEventCount === 'number' ? `${t('inheritedEvents')} ${item.qaPairs[0].inheritedEventCount}` : '',
                t('snapshotTimingNote'),
              ].filter((part) => part.length > 0).join(' · ')) : null,
              (item.qaPairs ?? []).map((pair, index) => h('article', {
                key: `${item.reportNumber}:${index}`,
                style: { ...card, padding: '12px 16px', display: 'grid', gap: '8px' },
              },
              h('div', null, h('div', { style: detail }, t('question')), h('p', { style: { ...title, marginTop: '2px' } }, pair.question)),
              h('div', null, h('div', { style: detail }, t('branchAnswer')), h('p', { style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px', whiteSpace: 'pre-wrap' } }, pair.branchAnswer)),
              typeof pair.startOffsetMs === 'number' ? h('div', null, h('div', { style: detail }, t('probeOffset')), h('p', { 'data-harness-probe-offset': String(pair.startOffsetMs), style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px' } }, `${pair.startOffsetMs} ms`)) : null,
              h('div', null, h('div', { style: detail }, t('ruleBasis')), h('p', { style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px' } }, pair.ruleBasis))))),
            h('div', { style: { display: 'grid', gap: '8px' } },
              h('h3', { style: title }, t('findings')),
              (item.findings ?? []).length === 0
                ? h('p', { 'data-harness-empty-findings': 'yes', style: hint }, t('emptyFindings'))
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
              h('div', { style: detail }, t('inspectorModel')),
              h('p', { 'data-harness-inspector-model-config': 'yes', style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px' } }, inspectorModelLine(t, item, settings)),
              h('div', { style: detail }, t('checkedModel')),
              h('p', { 'data-harness-model-config': 'yes', style: { margin: '2px 0 0', fontSize: '13px', lineHeight: '20px' } }, checkedModelLine(t, item))),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
              h('button', {
                type: 'button',
                'data-harness-export-round': item.reportNumber,
                onClick: () => {
                  setExportState('')
                  const params = new URLSearchParams({ report: item.reportNumber, session: item.sessionId })
                  fetch(`/dsh-auto-harness/export?${params.toString()}`, { credentials: 'same-origin', headers: { accept: 'application/json' } })
                    .then((response) => {
                      if (!response.ok) throw new Error('export')
                      return response.blob()
                    })
                    .then((blob) => {
                      const url = URL.createObjectURL(blob)
                      const link = document.createElement('a')
                      link.href = url
                      link.download = `check-${String(item.reportNumber).replace(/[^0-9A-Za-z_-]/g, '')}.json`
                      link.click()
                      URL.revokeObjectURL(url)
                    })
                    .catch(() => { setExportState(item.reportNumber) })
                },
                style: buttonStyle(false, false),
              }, t('exportRound')),
              exportState === item.reportNumber ? h('span', { role: 'status', style: hint }, t('exportRoundFailed')) : null),
            item.released === false ? h('div', { style: { display: 'grid', gap: '8px' } },
              h('p', { 'data-harness-open-hint': 'yes', style: hint }, t('openHint')),
              h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
              item.inspectorSessionId ? h('button', {
                type: 'button',
                'data-harness-open-check': item.inspectorSessionId,
                onClick: () => openConversation(item.inspectorSessionId, setOpenError),
                style: buttonStyle(false, false),
              }, t('openCheck')) : null,
              (item.probeSessionIds ?? []).map((id, index, probes) => h('button', {
                key: id,
                type: 'button',
                'data-harness-open-answer': id,
                onClick: () => openConversation(id, setOpenError),
                style: buttonStyle(false, false),
              }, answerButtonLabel(t, probes.length, index))),
              openError && (openError.id === item.inspectorSessionId || (item.probeSessionIds ?? []).includes(openError.id))
                ? h('span', {
                  role: 'status',
                  'data-harness-open-error': openError.id,
                  'data-harness-open-error-detail': openError.detail,
                  style: hint,
                }, openError.detail ? `${t('openFailed')} (${openError.detail})` : t('openFailed'))
                : null)) : null,
            h('p', { style: hint }, t(mode)))
          })))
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
          const report = newestFirst(session.reports)[0]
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
            const width = Math.min(440, window.innerWidth - 24, Math.max(300, bounds.right - bounds.left))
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
          const busy = manualCheckBlocked(sessionId, session.checkState, session.status?.settings)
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
              width: place ? `${place.width}px` : 'min(440px, calc(100vw - 24px))',
              minWidth: 'min(300px, calc(100vw - 24px))',
              maxWidth: 'min(440px, calc(100vw - 24px))',
              boxSizing: 'border-box',
              maxHeight: 'calc(100dvh - 12px - max(12px, var(--dsh-frame-overlay-top, 12px)))',
              overflowX: 'hidden',
              overflowY: 'auto',
              padding: '16px',
              margin: 0,
              border: 0,
              borderRadius: 'var(--dsw-radius-lg)',
              background: 'var(--dsw-specific-menu)',
              backdropFilter: 'var(--dsw-menu-backdrop-filter)',
              WebkitBackdropFilter: 'var(--dsw-menu-backdrop-filter)',
              '--dsw-elevation-stroke-color': 'var(--dsw-alias-border-l1)',
              boxShadow: 'var(--dsw-elevation-prominent)',
              color: 'var(--dsw-alias-label-secondary)',
              cursor: 'default',
              fontSize: '12px',
              lineHeight: '18px',
              '--dsh-scrollbar-thumb': 'var(--dsw-alias-scrollbar-bg-l2)',
              '--dsh-scrollbar-thumb-hover': 'var(--dsw-alias-scrollbar-hover-l2)',
            },
          },
          h('div', {
            'data-harness-dock-title': 'yes',
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '16px',
              marginBottom: '8px',
              color: 'var(--dsw-alias-label-primary)',
              fontWeight: 500,
            },
          },
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
            report ? statusIcon(statusTone(report.statusLabel), 14) : harnessMark(dockAccent(report)),
            h('span', { style: { minWidth: 0 } }, report ? statusText(t, report.statusLabel) : t('badgeIdle'))),
          h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, report && report.reportNumber ? report.reportNumber : '')),
          h('div', {
            'data-harness-dock-rule': 'yes',
            'aria-hidden': 'true',
            style: { marginBottom: '10px', borderTop: '0.5px solid var(--dsw-alias-border-l2)' },
          }),
          h('div', { style: { display: 'grid', gap: '10px' } },
          costCapNotice(t, session.status, sessionId, Array.isArray(session.reports) ? session.reports.length : 0),
          report
            ? h('div', { 'data-harness-dock-round': report.reportNumber },
              report.summary ? h('p', {
                style: {
                  margin: '0 0 10px',
                  color: 'var(--dsw-alias-label-secondary)',
                  fontSize: '12px',
                  lineHeight: '18px',
                  display: '-webkit-box',
                  WebkitLineClamp: 4,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                },
              }, report.summary) : null,
              (Array.isArray(report.findings) ? report.findings.slice(0, 2) : []).length > 0
                ? h('div', { style: { display: 'grid', gap: '6px', marginBottom: '10px' } },
                  report.findings.slice(0, 2).map((finding, index) => h('div', {
                    key: `${finding.title}:${index}`,
                    style: { color: 'var(--dsw-alias-label-secondary)' },
                  }, finding.title)))
                : null,
              h('dl', {
                'data-harness-dock-details': 'yes',
                'data-harness-usage-metrics': 'dock',
                style: {
                  display: 'grid',
                  gridTemplateColumns: 'minmax(76px, auto) minmax(0, 1fr)',
                  gap: '6px 16px',
                  margin: 0,
                  color: 'var(--dsw-alias-label-tertiary)',
                },
              },
              h('dt', { style: { minWidth: 0, margin: 0 } }, t('kpiNode')),
              h('dd', { style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', textAlign: 'right' } }, [nodeText(t, report.triggerNode), reportClock(report.createdAt)].filter((part) => part.length > 0).join(' · ')),
              h('dt', { style: { minWidth: 0, margin: 0 } }, t('kpiProbes')),
              h('dd', { style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' } }, String(report.probeCount ?? 0)),
              h('dt', { 'data-harness-dock-metric': 'uncached', style: { minWidth: 0, margin: 0 } }, t('checkTokens')),
              h('dd', { style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' } }, usageText(t, report.metrics?.extraTokens)),
              h('dt', { 'data-harness-dock-metric': 'cache', style: { minWidth: 0, margin: 0 } }, t('kpiCache')),
              h('dd', { style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' } }, percent((report.metrics ?? {}).branchCacheHitRate, t('notMeasured'))),
              h('dt', { 'data-harness-dock-metric': 'estimate', style: { minWidth: 0, margin: 0 } }, t('checkCost')),
              h('dd', { style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' } }, estimateLabel(t, report.metrics?.estimatedCostUsd, null, report.metrics?.pricingSource))))
            : h('p', { style: { margin: 0, color: 'var(--dsw-alias-label-secondary)' } }, t('empty')),
          h('dl', {
            'data-harness-dock-models': 'yes',
            style: {
              display: 'grid',
              gridTemplateColumns: 'minmax(76px, auto) minmax(0, 1fr)',
              gap: '6px 16px',
              margin: 0,
              color: 'var(--dsw-alias-label-tertiary)',
            },
          },
          h('dt', { style: { minWidth: 0, margin: 0 } }, t('inspectorModel')),
          h('dd', { 'data-harness-dock-model': 'inspector', style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', textAlign: 'right' } }, inspectorModelLine(t, report, session.status?.settings)),
          h('dt', { style: { minWidth: 0, margin: 0 } }, t('checkedModel')),
          h('dd', { 'data-harness-dock-model': 'checked', style: { minWidth: 0, margin: 0, color: 'var(--dsw-alias-label-secondary)', textAlign: 'right' } }, checkedModelLine(t, report))),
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
            }, t('badgeOpenPanel')))))
          const portal = createPortal || ((node) => node)
          const popup = open ? portal(popupBody, document.body) : null
          return h('span', {
            ref: rootRef,
            style: { display: 'inline-flex', maxWidth: '100%' },
          },
          h('button', {
            type: 'button',
            'data-harness-dock': 'yes',
            'data-harness-cost-cap': sessionCostRow(session.status, sessionId)?.costCapReached === true ? 'reached' : 'clear',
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
          const [uiLocale, setUiLocale] = React.useState(() => clientLocale())
          React.useEffect(() => {
            setUiLocale(clientLocale())
            try {
              return ctx.locale.subscribe(() => { setUiLocale(clientLocale()) })
            } catch {
              return undefined
            }
          }, [])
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
                { op: 'set', path: ['probeTemplate'], value: draft.probeTemplate },
                { op: 'set', path: ['probeInstructions'], value: draft.probeInstructions },
                { op: 'set', path: ['probeDifficulty'], value: draft.probeDifficulty },
                { op: 'set', path: ['probeCount'], value: count },
                { op: 'set', path: ['reportPrompt'], value: draft.reportPrompt },
                { op: 'set', path: ['extraCostCap'], value: Number.isFinite(cap) ? cap : 0.05 },
                { op: 'set', path: ['retention'], value: draft.retention === 'debug' || draft.retention === 'research' ? draft.retention : 'temporary' },
                { op: 'set', path: ['cleanupEnabled'], value: draft.cleanupEnabled === true },
                { op: 'set', path: ['cleanupDays'], value: wholeDays(draft.cleanupDays) ?? 7 },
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
          const badSizes = draft === null ? [] : invalidSizeParts(draft.tokenNodes)
          const badDays = draft !== null && wholeDays(draft.cleanupDays) === undefined
          const modeHint = draft.mode === 'warn' ? t('modeWarnHint') : draft.mode === 'intervene' ? t('modeInterveneHint') : t('modeObserveHint')
          return h('section', {
            'aria-label': t('title'),
            'data-harness-settings': 'yes',
            'data-harness-save-state': saveState,
            style: {
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              gap: '28px',
              width: '100%',
              maxWidth: '880px',
              minWidth: 0,
              boxSizing: 'border-box',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'inherit',
            },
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
          h('div', { style: stack, 'data-harness-inspector': 'yes' },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionModel')),
            h('p', { style: hint }, t('sectionModelHint')),
            h(InspectorModelPicker, {
              catalog,
              model: draft.inspectorModel,
              effort: draft.inspectorReasoningEffort,
              disabled: busy,
              onChange: (next) => edit({ ...draft, inspectorModel: next.inspectorModel, inspectorReasoningEffort: next.inspectorReasoningEffort }),
            })),
          h('div', { style: stack, 'data-harness-fixed': 'yes' },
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
                  placeholder: t('tokenNodesPlaceholder'),
                  disabled: busy,
                  'aria-label': t('tokenNodes'),
                  'aria-invalid': badSizes.length > 0,
                  onChange: (event) => edit({ ...draft, tokenNodes: event.target.value }),
                  style: { ...wideFieldStyle, marginTop: '8px' },
                }),
                badSizes.length > 0
                  ? h('p', {
                    key: 'invalid',
                    role: 'alert',
                    'data-harness-token-nodes-error': 'yes',
                    style: { ...detail, color: 'var(--dsw-alias-state-error-primary)', marginTop: '6px' },
                  }, `${t('tokenNodesInvalid')} ${badSizes.join(', ')}`)
                  : null,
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
          h('div', { style: stack },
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
              ], null),
              h('div', { style: { ...stack, gap: '6px', padding: '4px 0 12px' } },
                h('div', { style: title }, t('promptProbeTitle')),
                h('p', { style: hint }, t('promptPreviewHint')),
                h('pre', {
                  'data-harness-prompt-preview': 'probe',
                  'data-harness-prompt-locale': uiLocale,
                  style: promptStyle,
                }, usedPrompts({
                  template: draft.probeTemplate,
                  difficulty: draft.probeDifficulty,
                  count: draft.probeCount,
                  instructions: draft.probeInstructions,
                  report: draft.reportPrompt,
                  locale: uiLocale,
                }).probe)))),
          h('div', { style: stack },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionReport')),
            h('p', { style: hint }, t('sectionReportHint')),
            h('textarea', {
              'data-harness-report-prompt': 'yes',
              value: draft.reportPrompt,
              disabled: busy,
              'aria-label': t('reportPrompt'),
              onChange: (event) => edit({ ...draft, reportPrompt: event.target.value }),
              style: areaStyle,
            }),
            h('div', { style: title }, t('promptReportTitle')),
            h('p', { style: hint }, t('promptPreviewHint')),
            h('pre', {
              'data-harness-prompt-preview': 'report',
              'data-harness-prompt-locale': uiLocale,
              style: promptStyle,
            }, usedPrompts({
              template: draft.probeTemplate,
              difficulty: draft.probeDifficulty,
              count: draft.probeCount,
              instructions: draft.probeInstructions,
              report: draft.reportPrompt,
              locale: uiLocale,
            }).report)),
          h('div', { style: stack },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('sectionMode')),
            segments(h, {
              label: t('mode'),
              value: draft.mode,
              onChange: (mode) => edit({ ...draft, mode }),
              items: MODES.map((mode) => ({ id: mode, label: t(mode) })),
            }),
            h('p', { style: hint }, modeHint)),
          h('div', { style: stack, 'data-harness-placement-setting': 'yes' },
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
          h('div', { style: stack, 'data-harness-retention-setting': 'yes' },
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
          h('div', { style: stack, 'data-harness-cleanup-setting': 'yes' },
            h('h3', { style: { ...title, fontSize: '13px' } }, t('cleanupTitle')),
            h('p', { style: hint }, t('cleanupHint')),
            toggle(h, {
              name: 'cleanup-enabled',
              label: t('cleanupEnabled'),
              checked: draft.cleanupEnabled,
              disabled: busy,
              onChange: (value) => edit({ ...draft, cleanupEnabled: value }),
            }),
            h('label', { style: title }, t('cleanupDays')),
            h('input', {
              'data-harness-cleanup-days': 'yes',
              type: 'number',
              min: 1,
              max: 3650,
              step: 1,
              value: draft.cleanupDays,
              disabled: busy,
              'aria-label': t('cleanupDays'),
              'aria-invalid': badDays ? 'true' : 'false',
              onChange: (event) => edit({ ...draft, cleanupDays: event.target.value }),
              style: { ...fieldStyle, maxWidth: '120px' },
            }),
            badDays
              ? h('p', { role: 'status', 'data-harness-cleanup-days-error': 'yes', style: hint }, t('cleanupDaysInvalid'))
              : h('p', { style: hint }, t('cleanupDaysHint'))),
          h('div', { style: stack },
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
              disabled: busy || badSizes.length > 0 || badDays,
              onClick: save,
              style: buttonStyle(true, busy || badSizes.length > 0 || badDays),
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
