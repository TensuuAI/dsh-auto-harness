# dsh-auto-harness

[**中文**](#zh)

Attention check for [DSH](https://github.com/deepseek-ai/deepseek-harness) Web. The package name is `dsh-auto-harness`. After a conversation grows, is compacted, or you ask for a check, the plugin writes questions from the project instructions already loaded in the session, compares them with answers from that point in the conversation, and saves one report.

Version 0.1.0. Apache-2.0. Node.js 22 or newer. DSH `>=0.3.0-rc.2 <0.4.0`.

<a id="en"></a>

## Contents

- [Install](#install)
- [How a check runs](#how-a-check-runs)
- [Where a result shows up](#where-a-result-shows-up)
- [Settings](#settings)
- [The report](#the-report)
- [A check you start by hand](#a-check-you-start-by-hand)
- [Hidden conversations](#hidden-conversations)
- [Extra-cost cap](#extra-cost-cap)
- [How long things are kept](#how-long-things-are-kept)
- [Development](#development)
- [中文说明](#zh)

## Install

From the machine that runs DSH, add this checkout to the Web profile. `dsh plugin` forwards the arguments to pnpm in that profile, and because this package declares `dsh.bundle`, DSH appends the bundle for you:

```sh
dsh plugin --profile web add /absolute/path/to/dsh-auto-harness
dsh --profile web --dump-config
```

The dump should include a `# == dsh-auto-harness` layer. Start Web, or restart it if it was already running, and open **Settings**. **Attention check** is in the section list. The same plugin draws the badge on the composer and the report in the session.

`cordis.patch.yml` in this package only inserts the plugin. Leave the profile's own patch file alone.

## How a check runs

Checks are on by default. A check uses two hidden conversations. It does not pause or stop the session. **Remind next turn** is the only mode that can place one reminder before the next turn.

1. The check conversation writes the questions, then the report. Its model is the one you pick in settings. An empty model uses this session's model. An empty thinking depth follows the provider default and is left off the request.
2. Each question is answered from a fork of the conversation at that point, on this session's model. The question has to be answerable from that frozen conversation.
3. The report is written from those answers. Questions, finding titles, finding details, the summary, and the recommendation follow the Web interface language. Before any language has been remembered, that language is English.

The plugin does not search for instruction files. DSH loads the project instructions into the check conversation the same way it loads them for a new session in that folder. A session with no project folder cannot be checked.

Automatic checks run from the latest completed turn:

- **After compaction.** When that switch is on, a new compaction summary writes one report. This still runs when the extra-cost cap is already spent, and that turn does not also write a size report.
- **At a size.** When the conversation first reaches a size in the size box, one report is written for the largest size reached. A later, larger size can write another report. A fixed size and a percent that land on the same token count are one size. Size checks stop when the extra-cost cap is spent.

The plugin does not check its own check conversations or answer conversations, so a check does not start another check.

## Where a result shows up

The composer shows the latest report as a small badge. Select it to open the card: status, report number, a short summary, why the check ran, and **Run check now**.

![The composer badge for the latest check.](docs/images/dock-badge.png)

*The latest report, collapsed to a badge on the composer.*

![The expanded composer card for report 020.](docs/images/dock-card.png)

*The same badge opened. This profile had already reached the extra-cost cap, so the card says automatic size checks are paused.*

**View all check records** opens the full history. By default that history is a tab beside Chat and Trajectory. Settings can move it to the right sidebar instead.

## Settings

Open **Settings**, then **Attention check**. The page is the profile-wide setup. A change is saved with **Save**.

![Attention check settings, from the model through the size box.](docs/images/settings.png)

*Model, size box, compaction, and the hand-check switch. The sizes in the box are whatever this profile last saved. A new install starts from `128K, 192K, 256K, 512K, 768K, 80%`.*

![Retention, report cleanup, and the extra-cost cap.](docs/images/settings-lower.png)

*Where the history sits, how long the hidden conversations and the saved reports last, and the extra-cost cap.*

| Setting | Starting value | What it does |
|---|---|---|
| Turn checks on | On | Off skips automatic checks and **Run check now**. |
| When a problem shows up | Record only | **Record only** saves the report and leaves the conversation unchanged. **Show advice** writes the advice in the report and still leaves the conversation unchanged. **Remind next turn** places one reminder before the next turn. The session is not paused or stopped. |
| Model used for the check | This session's model | Questions and the report use this model and thinking depth. The list matches the session model picker. |
| When the conversation reaches these sizes | `128K, 192K, 256K, 512K, 768K, 80%` | `128K` is 128,000 tokens and `1M` is 1,000,000. `80%` is that share of the active model's context limit. If the limit cannot be read, the percent uses 1,000,000 tokens, so 80% is 800,000. |
| After the context is compacted | On | One report after a new compaction summary. |
| When you check by hand | On | **Run check now** writes one report. |
| Check again when risk rises | Off | Optional extra check when risk rises. The checks above still run when this is off. |
| How detailed the questions are | Standard | Standard, Lightweight, or Strict. The questions still come from the loaded instructions. |
| Extra requirements | Empty | Text added to the question prompt. |
| How hard the questions are | Mixed | Simple, Mixed, or Strict. |
| Number of questions | 3 | A whole number from 1 to 8. |
| Adjust the questions when risk changes | Off | Optional. The fixed way of asking still applies. |
| Instructions for writing the report | Empty | Empty uses the built-in report instructions. |
| Where the check results appear | Top session tab | Top session tab, or the right sidebar. |
| How long the check conversations are kept | Close after use | See [Hidden conversations](#hidden-conversations). |
| Delete old check reports | On, 7 days | See [How long things are kept](#how-long-things-are-kept). |
| Limit on extra use by automatic checks | 0.05 | See [Extra-cost cap](#extra-cost-cap). |

The settings page also shows the prompt that will be sent for the questions and the prompt that will be sent for the report. Both note that the writing follows the current interface language, and that the status stays one of the three fixed labels.

## The report

Each report has a number, a time, why it ran, and a status. The stored status is one of `正常`, `建议关注`, or `存在偏离`. The page shows that as **Normal**, **Needs attention**, or **Did not follow the instructions**.

The body has the questions and the answers from that point in the conversation, the project instruction each question was checked against, what turned up, a conclusion, and what to do. It also records the check model, how many questions were asked, how much of the comparison answer was reused from earlier text, and an estimated extra cost. The dollar figure is a list-price estimate, not a bill.

Reports are stored in the profile at `dsh-auto-harness/reports.json`, next to `status.json`. The files are written so only the owner can read them. **Export this round** downloads one report. **Export the check records** is on the settings page.

## A check you start by hand

**Run check now** is on the composer card and on an empty history. It checks the current conversation immediately. It does not wait for a size, and it does not stop because the extra-cost cap or the automatic budget is already spent.

It does stop when checks are turned off, when a check is already running, or when this session has no saved turn yet. A session with no project folder fails before any question is written.

## Hidden conversations

The check conversation and the answer conversations are DSH subagent sessions. They stay out of the left session list. Check conversations are named `harness-inspector-…`. Answer conversations are named `harness-probe-…`. With more than one question, the answer buttons are numbered.

| Retention | What you get |
|---|---|
| Close after use | The default. After the report is saved, the live check and answer agents are closed. The saved report remains. Closing an agent does not delete its session file. |
| Keep and allow opening | The agents stay open. The report shows a hint and one button for the check conversation plus one for each answer. |
| Keep everything | The report also stores the snapshot id, the hidden session ids, the check model, the thinking depth, and the question count. The live agents are still closed, so the open buttons are not shown. |

![A debug report with the hint and the two open buttons.](docs/images/report-open.png)

*A report kept for opening. The hint sits above **Open check conversation** and **Open answer conversation**.*

Opening a button prepares that hidden session, then shows it in the main conversation. If that fails, the history says it could not open the conversation, and the browser console records the reason under `[dsh-auto-harness]`.

## Extra-cost cap

Automatic size checks spend extra tokens on the check conversation and the answer conversations. The cap compares those spent tokens with the length of the current conversation. The length is the bytes already sent, divided by 4 and rounded, and at least 1. When the ratio reaches the cap, later size checks are skipped.

The starting cap is `0.05`, five percent. `0` does not limit automatic checks. The field accepts `0` through `1`.

A report written because the context was compacted still runs after the cap is spent. **Run check now** still runs. The composer card says so when the cap has been reached for that session. You can raise the limit in settings.

## How long things are kept

**Delete old check reports** is on by default and keeps 7 days. The plugin deletes saved reports and status notes older than that when it starts, and again about once an hour. Days are a whole number from 1 to 3650. Turning the switch off leaves those files untouched.

This cleanup does not delete hidden session files. How long those live agents stay open is the retention setting above.

## Development

The package is private and links `@deepseek-ai/cosmokit` and `@deepseek-ai/schemastery` from a sibling `dsh` checkout. From this directory, with Node.js 22:

```sh
npx tsc --noEmit
node --import tsx --test tests/**/*.test.ts
```

---

<a id="zh"></a>

# 中文说明

[English](#en)

这是 DSH Web 的注意力检测插件。包名是 `dsh-auto-harness`。对话变长、上下文被压缩，或者你自己要求检查时，插件按这个会话里已经加载的项目说明来提问，再拿当时的对话回答来对照，并保存一份检查报告。

版本 0.1.0。Apache-2.0。需要 Node.js 22 或更新版本，以及 DSH `>=0.3.0-rc.2 <0.4.0`。

## 目录

- [安装](#install-zh)
- [一次检查怎么跑](#run-zh)
- [结果出现在哪里](#where-zh)
- [设置](#settings-zh)
- [报告](#report-zh)
- [手动检测](#manual-zh)
- [内部对话](#hidden-zh)
- [额外费用上限](#cap-zh)
- [记录保留多久](#keep-zh)
- [开发](#dev-zh)

<a id="install-zh"></a>
## 安装

在运行 DSH 的机器上，把这份代码加进 Web 配置档。`dsh plugin` 会把参数转给该配置档里的 pnpm。这个包声明了 `dsh.bundle`，所以 DSH 会自己把这个包加进配置档的 bundle 列表：

```sh
dsh plugin --profile web add /absolute/path/to/dsh-auto-harness
dsh --profile web --dump-config
```

导出的配置里应有一层 `# == dsh-auto-harness`。然后启动 Web；如果 Web 已经在跑，重新启动它。打开**设置**，侧栏里有**注意力检测**。同一个插件会在输入栏显示徽章，并在会话里显示报告。

这个包里的 `cordis.patch.yml` 只负责插入插件。不要改配置档自己的补丁文件。

<a id="run-zh"></a>
## 一次检查怎么跑

检查默认是开的。一次检查用两个内部对话。它不会暂停或停掉会话。只有**下一轮提醒**会在下一轮之前放一条提醒。

1. 检查对话负责写问题和报告。模型用设置里选的那个。模型留空时，用这个会话自己的模型。思考深度留空时，跟随服务商的默认值，请求里不带这个字段。
2. 每个问题都从当时的对话分叉出来回答，用的是这个会话的模型。问题必须能只靠那段冻结的对话来答。
3. 报告根据这些回答来写。问题、发现的标题和说明、结论、下一步建议，都按 Web 界面语言来写。还没有记住任何语言时，用英语。

插件自己不去找说明文件。DSH 会像给该目录里的新会话一样，把项目说明加载进检查对话。没有项目文件夹的会话不能检查。

自动检查看的是最近一轮已经完成的对话：

- **上下文压缩之后。** 这个开关开着时，新的压缩摘要会写一份报告。额外费用已经到顶时，这一份仍然会写，而且这一轮不再另写一份按长度触发的报告。
- **到达某个长度。** 对话第一次到达长度框里的某个大小时，按这次到达的最大那个大小写一份报告。以后到达更大的大小，可以再写一份。固定大小和百分比算出同一个 token 数时，只算一个大小。额外费用到顶之后，按长度触发的检查会停。

插件不会再检查自己的检查对话和回答对话，所以一次检查不会再引出下一次检查。

<a id="where-zh"></a>
## 结果出现在哪里

输入栏用一枚小徽章显示最近一份报告。点开后是一张卡：状态、报告编号、短摘要、这次为什么检查，以及**手动检测**。

![输入栏上最近一次检查的徽章。](docs/images/dock-badge.png)

*最近一份报告收成输入栏上的一枚徽章。*

![报告 020 展开后的卡片。](docs/images/dock-card.png)

*同一枚徽章点开之后。这个配置档的额外费用已经到顶，所以卡片写明按长度触发的自动检查先停着。*

**查看全部检查记录** 打开完整历史。默认历史在「聊天」和「轨迹」旁边的顶部标签里。设置里可以改到右侧边栏。

<a id="settings-zh"></a>
## 设置

打开**设置**，再点**注意力检测**。这一页是整个配置档共用的。改完用**保存**。

![注意力检测设置，从模型到长度框。](docs/images/settings.png)

*模型、长度框、压缩后检查，以及手动检测开关。框里的数字是这个配置档上次保存的值。新安装的起始值是 `128K, 192K, 256K, 512K, 768K, 80%`。*

![对话保留、报告清理和额外费用上限。](docs/images/settings-lower.png)

*历史放在哪里、内部对话和已保存的报告留多久，以及额外费用上限。*

| 设置 | 起始值 | 作用 |
|---|---|---|
| 开启检查 | 开 | 关掉之后，自动检查和**手动检测**都不跑。 |
| 发现问题时 | 只记录 | **只记录**保存报告，对话不变。**给出建议**把建议写进报告，对话仍然不变。**下一轮提醒**在下一轮之前放一条提醒。会话不会被暂停或停掉。 |
| 检查使用的模型 | 这个会话的模型 | 问题和报告用这里的模型和思考深度。列表与会话的模型选择器相同。 |
| 对话到达这些大小时 | `128K, 192K, 256K, 512K, 768K, 80%` | `128K` 是 128,000 个 token，`1M` 是 1,000,000。`80%` 是当前模型上下文上限的这个比例。读不到上限时，百分比按 1,000,000 个 token 算，所以 80% 是 800,000。 |
| 上下文压缩之后 | 开 | 出现新的压缩摘要后写一份报告。 |
| 手动检测时 | 开 | 按**手动检测**写一份报告。 |
| 风险升高时再检查 | 关 | 可选。风险升高时再查一次。关掉时，上面的检查照常跑。 |
| 问题写多细 | 标准 | 标准、简略或严格。问题本身仍来自已加载的说明。 |
| 额外要求 | 空 | 加在写问题的提示后面。 |
| 问题难度 | 混合 | 简单、混合或严格。 |
| 问题数量 | 3 | 1 到 8 的整数。 |
| 风险变化时调整问题 | 关 | 可选。固定的提问方式仍然生效。 |
| 写报告的说明 | 空 | 留空就用内置的报告说明。 |
| 检查结果显示在哪里 | 顶部会话标签 | 顶部会话标签，或右侧边栏。 |
| 检查对话保留多久 | 用完即关 | 见[内部对话](#hidden-zh)。 |
| 删除旧的检查报告 | 开，7 天 | 见[记录保留多久](#keep-zh)。 |
| 自动检查的额外用量上限 | 0.05 | 见[额外费用上限](#cap-zh)。 |

设置页还会显示写问题用的提示，以及写报告用的提示。两处都写明：文字跟随当前界面语言，状态仍然是那三个固定标签之一。

<a id="report-zh"></a>
## 报告

每份报告有编号、时间、触发原因和状态。存下来的状态是 `正常`、`建议关注`、`存在偏离` 三者之一。界面上显示成**正常**、**建议关注**或**存在偏离**。英文界面则显示成 Normal、Needs attention、Did not follow the instructions。

正文包括当时的问题和回答、每个问题对照的项目说明、发现了什么、结论，以及下一步。另外记下检查用的模型、问题数量、对照回答里有多少是复用的已有文本，以及估算的额外费用。美元数字是按标价估算的，不是账单。

报告存在配置档的 `dsh-auto-harness/reports.json`，旁边是 `status.json`。文件写成只有所有者可以读。**导出这一轮**下载一份报告。**导出检查记录**在设置页。

<a id="manual-zh"></a>
## 手动检测

**手动检测**在输入栏的卡片上，也在还没有报告的历史里。它立刻检查当前对话。它不等到某个长度，也不会因为额外费用上限或自动检查的预算已经用完而停下来。

它会停的情况是：检查被关掉、已经有一次检查在跑，或者这个会话还没有保存过一轮对话。没有项目文件夹的会话，在写出问题之前就会失败。

<a id="hidden-zh"></a>
## 内部对话

检查对话和回答对话是 DSH 的子代理会话，不会出现在左侧会话列表里。检查对话的名字是 `harness-inspector-…`。回答对话的名字是 `harness-probe-…`。问题多于一个时，回答按钮会带编号。

| 保留方式 | 结果 |
|---|---|
| 用完即关 | 默认。报告保存后，检查和回答的活动代理会关掉。已保存的报告还在。关掉代理不会删掉会话文件。 |
| 保留并允许打开 | 代理保持打开。报告上有一句说明，以及打开检查对话的按钮和每个回答对话的按钮。 |
| 全部保留 | 报告里还会记下快照编号、内部会话编号、检查模型、思考深度和问题数量。活动代理仍然会关掉，所以没有打开按钮。 |

![调试保留的报告，带说明和两个打开按钮。](docs/images/report-open.png)

*一份可以打开的报告。说明在**打开检查对话**和**打开回答对话**的上面。*

按下按钮会先准备那个内部会话，再把它显示到主对话里。打不开时，历史里会说明打不开这个对话，浏览器控制台会在 `[dsh-auto-harness]` 下面记下原因。

<a id="cap-zh"></a>
## 额外费用上限

按长度触发的自动检查，会在检查对话和回答对话上多花 token。上限拿这些已花费的 token，去除以当前对话的长度。长度是已经发送的字节数除以 4，再四舍五入，并且至少为 1。比例达到上限后，后面的长度检查会跳过。

起始上限是 `0.05`，也就是百分之五。`0` 表示不限制自动检查。这个字段可以填 `0` 到 `1`。

因为上下文被压缩而写的报告，在上限用完之后仍然会跑。**手动检测**也仍然会跑。某个会话已经到顶时，输入栏的卡片会写明这一点。上限可以在设置里调高。

<a id="keep-zh"></a>
## 记录保留多久

**删除旧的检查报告**默认开启，保留 7 天。插件在启动时，以及大约每小时，删掉比这个天数更旧的已保存报告和状态记录。天数是 1 到 3650 的整数。关掉开关后，这些文件保持原样。

这项清理不删除内部会话文件。那些活动代理开着多久，由上面的保留方式决定。

<a id="dev-zh"></a>
## 开发

这个包是私有的。`@deepseek-ai/cosmokit` 和 `@deepseek-ai/schemastery` 从旁边的 `dsh` 检出目录链接进来。在本目录、Node.js 22 下：

```sh
npx tsc --noEmit
node --import tsx --test tests/**/*.test.ts
```
