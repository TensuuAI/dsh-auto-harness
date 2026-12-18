# dsh-auto-harness

<p align="center">
  <img src="docs/images/mascot.jpg" alt="dsh-auto-harness" width="360" />
</p>

[**中文**](#zh)

<a id="en"></a>

`dsh-auto-harness` is the attention check for [DSH](https://github.com/deepseek-ai/deepseek-harness) Web. A long session can keep going after the project instructions loaded at the start are no longer what the replies are following. The plugin asks that question of the conversation itself. DSH has already loaded those instructions. The plugin opens a hidden check conversation on a model you choose, asks it for a few questions that can be answered from the main conversation as it stood at that moment, and answers each question from a hidden fork of that same conversation. The check conversation then writes one report: a status, the findings, a short summary, and a recommendation. Each check is saved, numbered, and shown on the composer.

You stay in the same chat. The check leaves the transcript as it is, and the session keeps running. **Record only** leaves the next request unchanged. **Show advice** writes the advice in the report and still leaves the next request unchanged. **Remind next turn** places that report's recommendation before the next turn.

A check starts in one of three ways. **Run check now** checks this session immediately, including when the extra non-cached token cap is already spent. After a turn, a higher compaction count writes one report, and that new count is stored only after the report is saved, so a failed check is tried again on a later turn. If the turn was not a new compaction and the cap is not spent, a conversation that reaches a size you configured writes one report for the largest new size. One session runs one check at a time. Another session's check still runs. The badge, the check history, and **Settings → Attention check** are where you read the result and change the model, the sizes, the cap, and how long the hidden conversations stay open.

Version 0.1.0. Apache-2.0. Node.js 22 or newer. DSH `>=0.3.0-rc.2 <0.4.0`.

The Web check runs through `src/reports/live.ts`: AI questions, an open report, a native hidden fork, and fixed size nodes. The earlier research stack under `src/probeRunner/` and the fixed Pass / Fail probes stays a separate evaluation tool. See [Product path and research framework](docs/product-and-research.md).

![The conversation, the Attention check panel, and the open check card.](docs/images/overview.png)

*The chat stays in view. The latest check is open on the composer card, and the same report is in the panel on the right.*

## What Attention check does

A long session can lose instructions that were loaded at the start. Attention check does not search for those files, and it does not grade the chat with a fixed pass/fail board. DSH loads the project instructions into a hidden check conversation. The plugin asks that conversation for a few questions, gets an answer to each question from the main conversation as it stood at that moment, and writes one report about whether those answers still follow the loaded instructions.

The questions have to be answerable from that frozen conversation, and they do not name the instruction they are testing. Each question also keeps a one-sentence basis: which loaded instruction it was checking.

You stay in the same chat. The check does not run tools and does not edit the transcript. It does not pause or stop the session. **Record only** leaves the next request unchanged. **Show advice** writes the advice in the report and still leaves the request unchanged. **Remind next turn** places that report's recommendation before the next turn.

You meet the result in three places:

- A badge on the composer, and the card that opens from it.
- The check history, in a tab beside Chat and Trajectory, or in the right sidebar.
- **Settings → Attention check**, for the model, the sizes, the cap, and how long the hidden conversations are kept.

## When a check runs

A finished turn can write a report for two automatic reasons. A button writes one for a third reason. One session runs one check at a time. A check already running in another session does not cancel this one. A hidden check conversation or answer conversation never starts another check.

**By hand.** **Run check now**, on the composer card or on an empty history, checks this session immediately. It does not wait for a size, and a spent extra non-cached token cap does not stop it. It does stop when **Turn checks on** is off, when **When you check by hand** is off, when this session already has a check running, or when the session has no saved turn yet. If this Web process still has the turn, it uses that turn. Otherwise it reads the stored session log. When the check starts, that log is read once and the latest started point is frozen. Every answer in the round uses that same point, so the current turn stays in the comparison even if the conversation continues. A session with no project folder stops before any question is written.

**After compaction.** After a completed turn, with **After the context is compacted** on, a higher compaction count than the one stored for this session writes one report. That new count is stored only after the report is saved. A check that fails leaves the old count, so a later turn tries the same compaction again. The first time the plugin sees a session, it stores the current count and does not write that report. A compaction report still runs when the extra non-cached token cap is already spent. That same turn does not also write a size report.

**At a size.** If that turn was not a new compaction, and the extra non-cached token cap is not spent, the plugin looks at the size box. The conversation length is the bytes already sent, divided by 4. The first time that length reaches a configured size this session has not already reported, one report is written for the largest such size. A later, larger size can write another report. A size that was already reported is not reported again, and reaching a larger size also covers the smaller ones.

`128K` is 128,000 tokens and `1M` is 1,000,000. Letter case does not matter. A percent is that share of the active model's context limit. If the limit cannot be read, the percent uses 1,000,000 tokens, so 80% is 800,000. A fixed size and a percent that land on the same token count are one size. A new install starts from `128K, 192K, 256K, 512K, 768K, 80%`.

## What one check does

Every trigger above follows the same steps.

```mermaid
flowchart TD
  done["A turn finishes"] --> which{"Why this check runs"}
  which -->|"Run check now"| hand["Hand check"]
  which -->|"Compaction count went up"| compact["Compaction check"]
  which -->|"A new size, under the cap"| size["Size check"]
  hand --> questions["Hidden check conversation writes the questions"]
  compact --> questions
  size --> questions
  questions --> answers["Each question is answered from one shared saved point"]
  answers --> report["The check conversation writes the report"]
  report --> saved["The report is saved and shown on the badge"]
```

1. Open a hidden check conversation. Its id starts with `harness-inspector-`. The model is the one in settings, or this session's model when that field is empty. An empty thinking depth follows the provider default and is left off the request.
2. Ask for the configured number of questions, each with a one-sentence basis. How detailed the questions are, how hard they are, and any extra requirements come from settings. The questions and the basis are written in the current Web interface language. English is used until the client has reported a language. If the reply is not the expected JSON, the plugin asks once more. If there is still no question, the check stops and the panel says that no check questions were written.
3. For each question, open a hidden answer conversation. Its id starts with `harness-probe-`. When the check starts, the plugin reads the main conversation once and freezes that point as `checkpointSeq`. Every answer conversation in the round is cut at that exact point, so a later message in the main conversation does not move the snapshot. An automatic check freezes the turn that just finished: an open turn uses the last stored event, and a closed turn stops at that completed turn. A hand check freezes the latest started point. Each probe is started from the live log, so the probes can begin a short time apart. The report records `checkpointSeq`, how many events the fork inherited, and each probe's start time and its offset from the check start. That small start-time gap is expected. The answer is only text the probe writes after its own question. An older assistant message from the inherited conversation is not used. If the probe writes no new text, the check stops and the panel says the probe did not write a new answer. The answer uses this session's model.
4. Send those questions and answers back to the check conversation and ask for the report: one status, the findings, a summary, and a recommendation, in the interface language. One retry if that reply is not the expected JSON. If it still is not, the panel says that no check report was written.
5. Save the report under the next number, such as `#020`, and show it on the badge. Unless retention is **Keep and allow opening**, the live agents are closed. The saved report remains either way.

The plugin remembers the interface language the Web client last sent. A hand check sends the language with the request. An automatic check uses the remembered one.

## Where a result shows up

Before any report, the composer badge says **No check yet**. While a hand check runs, it says **Checking**. After a report, it shows that report's status.

![The composer badge for the latest check.](docs/images/dock-badge.png)

*The latest report, collapsed to a badge on the composer.*

Select the badge to open the card. The card has the status and the report number, the token-cap notice when this session has reached the cap, a short summary, up to two finding titles, why the check ran, the question count, the extra non-cached token share, the cache hit rate, and the estimated extra cost. **Run check now** starts a hand check. **View all check records** opens the history. Escape, or a click outside the card, closes it.

![The expanded composer card for report 024.](docs/images/dock-card.png)

*The same badge opened. This profile had already reached the extra non-cached token cap, so the card says automatic size checks are paused. A hand check and a compaction report still run.*

The history lists every report for this session, newest first. A row shows the report number and why it ran. Open a row for the questions, the answers, the findings, and, when retention kept the agents, the buttons that open those conversations. The history sits in a tab beside Chat and Trajectory. Settings can move that same panel to the right sidebar.

## Settings

Open **Settings**, then **Attention check**. The page is the profile-wide setup. A change is kept with **Save**.

![Attention check settings, from the model through the size box.](docs/images/settings.png)

*Model, size box, compaction, and the hand-check switch. The sizes in the box are whatever this profile last saved. A new install starts from `128K, 192K, 256K, 512K, 768K, 80%`.*

![Retention, report cleanup, and the extra non-cached token cap.](docs/images/settings-lower.png)

*Where the history sits, how long the hidden conversations and the saved reports last, and the extra non-cached token cap.*

| Setting | Starting value | What a check uses it for |
|---|---|---|
| Turn checks on | On | Off skips automatic reports and **Run check now**. |
| When a problem shows up | Record only | **Record only** saves the report and leaves the next request unchanged. **Show advice** writes the advice in the report and still leaves the request unchanged. **Remind next turn** places that report's recommendation before the next turn. The session is not paused or stopped. |
| Model used for the check | This session's model | The check conversation uses this model and thinking depth. The list matches the session model picker. |
| When the conversation reaches these sizes | `128K, 192K, 256K, 512K, 768K, 80%` | The sizes that can write a report. See [When a check runs](#when-a-check-runs). |
| After the context is compacted | On | A new compaction summary can write one report. |
| When you check by hand | On | Off leaves automatic checks running and stops **Run check now**. |
| How detailed the questions are | Standard | Standard, Lightweight, or Strict. Standard covers loaded instructions a long conversation could lose. Lightweight keeps each question short. Strict presses on the instruction that is easiest to drift from. |
| Extra requirements | Empty | Text added to the question prompt. |
| How hard the questions are | Mixed | Simple prefers short routine checks. Mixed mixes a recall check with a behavioral check. Strict prefers conflict checks. |
| Number of questions | 3 | A whole number from 1 to 8. |
| Instructions for writing the report | Empty | Empty asks whether the answers show context drift or attention loss. Other text replaces that sentence. The status still has to be one of the three labels below. |
| Where the check results appear | Top session tab | Top session tab, or the right sidebar. |
| How long the check conversations are kept | Close after use | See [Hidden conversations](#hidden-conversations). |
| Delete old check reports | On, 7 days | See [How long reports are kept](#how-long-reports-are-kept). |
| Extra non-cached token share | 0.05 | See [Extra non-cached token limit](#extra-cost-cap). |

The settings page also shows the prompt that will be sent for the questions and the prompt that will be sent for the report. Both say that the writing follows the current interface language, and that the status stays one of the three fixed labels.

**Check again when risk rises** and **Adjust the questions when risk changes** are not on this page. They had no defined check: no risk measure, and no rule for changing the questions. A profile that already stored those two values still loads. They do not change a check.

## The report

Each saved report has a number, the time, why it ran (`manual`, `compaction`, or a size such as `128K` or `80%`), how many times the context had been compacted, and a status. The prompt requires the status to be one of `正常`, `建议关注`, or `存在偏离`. The page shows that as **Normal**, **Needs attention**, or **Did not follow the instructions**.

The body has, for each question:

- the question
- the answer from the conversation at that point
- the project instruction it was checked against

Then the findings (a title and a detail for each), the conclusion, and what to do. It also records the session model, the question count, the extra non-cached token share, the cache hit rate, and an estimated extra cost. It stores the probe-question prompt and the report prompt that were sent on that run, and the prompt version `probe-strategy-v1`. A later change in settings does not rewrite those texts. When a checkpoint was frozen, it also stores `checkpointSeq` and the exact cut `{ kind: 'exact', atSeq }`. It compares the probe fork's system prompt and tool schemas with the parent at that checkpoint, records whether each matched or the concrete difference, and keeps `inputEqual` false so a mismatch is never treated as the same effective input. **Export this round** includes the same fields. The dollar figure is a list-price estimate, not a bill. When the model catalog has no price, and the model is not DeepSeek Flash, the estimate says the price is unknown instead of using the Flash list. A missing usage count is shown as **Not measured yet**.

Reports are stored in the profile at `dsh-auto-harness/reports.json`, next to `status.json`. The files are written so only the owner can read them. If that file cannot be read, it is left in place and the session says the saved reports could not be read. The plugin does not replace it with an empty history. **Export this round** downloads one report. **Export the check records** is on the settings page.

## Hidden conversations

The check conversation and the answer conversations are DSH subagent sessions, so they stay out of the left session list. Check conversations are named `harness-inspector-…`. Answer conversations are named `harness-probe-…`.

| Retention | What you get |
|---|---|
| Close after use | The default. After the report is saved, the live check and answer agents are closed. A check that fails first still closes them. The saved report remains. Closing an agent does not delete its session file. DSH session storage has no delete method, so these files stay on disk. The open buttons are not shown. |
| Keep and allow opening | The agents stay open. The report shows a hint and **Open check conversation**, plus **Open answer conversation** for each answer. With more than one answer, those buttons are numbered. |
| Keep everything | The report also stores the snapshot id, the hidden session ids, the check model, the thinking depth, and the question count. The live agents are still closed, so the open buttons are not shown. |

![A debug report with the hint and the two open buttons.](docs/images/report-open.png)

*A report kept for opening. The hint sits above **Open check conversation** and **Open answer conversation**.*

The hint reads: internal conversations kept in debug mode; the check conversation has this round's questions and report; an answer conversation has the reply from that point.

**Open check conversation** and **Open answer conversation** prepare that hidden session, then show it in the main conversation. If that fails, the history says **Could not open this conversation** and adds a short reason. The browser console records the same failure under `[dsh-auto-harness]`.

<a id="extra-cost-cap"></a>
## Extra non-cached token limit

Automatic size checks spend extra tokens on the check conversation and the answer conversations. The cap compares extra non-cached tokens already spent on this session with the length of the current conversation. Cache reads are not part of that total. It is not a dollar budget. The spent total stays after a report leaves the last 32, and after old reports are deleted. The length is the bytes already sent, divided by 4 and rounded, and at least 1. When that ratio reaches the cap, later size checks are skipped.

The starting cap is `0.05`, five percent. `0` does not limit automatic checks. The field accepts `0` through `1`.

A compaction report still runs after the cap is spent. **Run check now** still runs. The composer card and the history say so: automatic size checks are paused, and compaction checks and hand checks still run. Raise the limit in settings when you want size checks again.

The report, the composer card, and the session panel's top figures show the **latest check**: extra non-cached tokens for that check divided by the conversation length (`prefixBytes / 4`), the cache hit rate on comparison-answer prompts (`cacheRead / (input + cacheRead + cacheWrite)`), and a list-price estimate for that check (including cache reads) divided by the input price of the same length. The estimate says whether the price came from the model, from the published Flash list, or is unknown. A custom model is not priced as Flash. Because cache reads and output use different list prices, the cost share can be higher than the non-cached token share. Separately, the cap / budget line shows the **session total**: spent check tokens on this session divided by the current conversation length, with the configured cap — the same ratio automatic size checks use.

## How long reports are kept

**Delete old check reports** is on by default and keeps 7 days. The plugin deletes saved reports and status notes older than that when it starts, and again about once an hour. Days are a whole number from 1 to 3650. Turning the switch off leaves those files untouched.

This cleanup does not delete hidden session files or session directories. DSH's session storage can create, open, flush, stat, and list a session. It cannot delete one. The JSONL store leaves logs in place, and the SQLite store says sessions cannot be deleted. This plugin does not wipe those files. How long the live agents stay open is the retention setting above.

## Install

On the machine running DSH, install the plugin directly from npm into the Web profile, then check the configuration:

```sh
dsh plugin --profile web add @tensuuai/dsh-auto-harness
dsh --profile web --dump-config
```

The dump should include a `# == dsh-auto-harness` layer. Start Web, or restart it if it was already running, and open **Settings**. **Attention check** is in the section list. The same plugin draws the badge on the composer and the report in the session.

`cordis.patch.yml` in this package only inserts the plugin. Leave the profile's own patch file alone.

## Development

From the repository root, run the following commands with Node.js 22:

```sh
npx tsc --noEmit
node --import tsx --test tests/**/*.test.ts
```

---

<a id="zh"></a>

# 中文说明

[English](#en)

`dsh-auto-harness` 是 DSH Web 的注意力检测。会话一长，开头已经加载的项目说明，后面的回答可能就不再跟着走。这个插件要问的就是这件事，而且是拿这段对话自己来问。项目说明已经由 DSH 加载进会话。插件按你选的模型打开一个隐藏的检查对话，请它写出几个只能靠主对话当时的样子来回答的问题，再用这段对话的隐藏分叉逐个作答。检查对话随后写成一份报告：一个状态、发现、短摘要，以及一条建议。每一次检查都会保存、编号，并显示在输入栏上。

你还留在同一个聊天里。检查不改对话记录，会话也继续跑。**只记录**不改下一轮请求。**给出建议**把建议写进报告，下一轮请求仍然不变。**下一轮提醒**会在下一轮之前放上这份报告里的建议。

检查有三种开头。**手动检测**立刻检查这个会话，额外非缓存 token 已经到顶也照样做。一轮结束之后，压缩次数变高就写一份报告；新的次数要等报告保存成功才记下，所以失败的那次会在后面的一轮再试。这一轮不是新的压缩，而且这个占比还没到顶时，对话到达你设过的某个大小，就按其中最大的新大小写一份报告。一个会话同一时间只跑一次检查。另一个会话的检查仍会跑。徽章、检查历史，以及**设置 → 注意力检测**，用来看结果，也用来改模型、长度、上限，和内部对话留多久。

版本 0.1.0。Apache-2.0。需要 Node.js 22 或更新版本，以及 DSH `>=0.3.0-rc.2 <0.4.0`。

Web 上的检查走 `src/reports/live.ts`：AI 出题、开放式报告、原生隐藏分叉，以及固定长度节点。早期研究框架在 `src/probeRunner/`，固定 Pass / Fail 探针仍是独立的评测工具。见[产品路径与研究框架](docs/product-and-research.md)。

![对话区、右侧的注意力检测，以及展开的检查卡片。](docs/images/zh/overview.png)

*对话还在画面里。输入栏卡片上是最近一次检查，右边面板里是同一份报告。*

<a id="what-zh"></a>
## 注意力检测做什么

会话一长，开头加载的说明就可能跟丢。注意力检测自己不去找那些文件，也不用一张固定的通过/未通过表给聊天打分。DSH 把项目说明加载进一个隐藏的检查对话。插件请那个对话写出几个问题，再拿主对话在当时的样子来回答每个问题，然后写一份报告，看这些回答是否还遵守已加载的说明。

问题必须能只靠那段冻结的对话来答，而且问题里不点出它在测的那条说明。每个问题另外留一句依据：它对照的是哪一条已加载的说明。

你还留在同一个聊天里。检查不跑工具，也不改对话记录。它不会暂停或停掉会话。**只记录**不改下一轮请求。**给出建议**把建议写进报告，请求仍然不变。**下一轮提醒**会在下一轮之前放上这份报告里的建议。

结果出现在三个地方：

- 输入栏上的徽章，以及点开后的卡片。
- 检查历史。它在「聊天」和「轨迹」旁边的标签里，也可以改到右侧边栏。
- **设置 → 注意力检测**。这里选模型、长度、上限，以及内部对话留多久。

<a id="when-zh"></a>
## 什么时候会检查

一轮已经完成的对话，可以因为两个自动原因写报告。按钮是第三个原因。一个会话同一时间只跑一次检查。另一个会话正在检查，不会取消这一次。隐藏的检查对话和回答对话不会再引出下一次检查。

**手动。** 输入栏卡片上的**手动检测**，或空白历史里的同一个按钮，立刻检查这个会话。它不等到某个长度，额外非缓存 token 已经到顶也不会拦住它。检查被关掉、**手动检测时**关掉、这个会话已经有一次检查在跑，或者这个会话还没有保存过一轮对话时，它会停。这个 Web 进程还留着这一轮时，就用这一轮。否则就读已经存下的会话日志。检查一开始就把日志读一次，并冻结最近一个已经开始的位置。这一轮的每个回答都用这同一个位置，所以对话继续往下写时，当前这一轮仍然留在对照里。没有项目文件夹的会话，在写出问题之前就会停。

**上下文压缩之后。** **上下文压缩之后**开着时，压缩次数比这个会话记下的次数更高，就写一份报告。新的次数要等这份报告保存之后才记下。检查失败时，旧次数还在，后面的一轮会再试同一次压缩。插件第一次见到一个会话时，只记下当前次数，不写这份报告。额外非缓存 token 已经到顶时，压缩报告仍然会写。同一轮不再另写一份按长度触发的报告。

**到达某个长度。** 这一轮不是新的压缩，而且额外非缓存 token 还没到顶时，插件看长度框。对话长度是已经发送的字节数除以 4。这个长度第一次到达本会话还没报告过的某个大小时，按其中最大的那个大小写一份报告。以后到达更大的大小，可以再写一份。已经报告过的大小不会再报，到达更大的大小时，较小的那些也算覆盖过了。

`128K` 是 128,000 个 token，`1M` 是 1,000,000。大小写都可以。百分比是当前模型上下文上限的这个比例。读不到上限时，百分比按 1,000,000 个 token 算，所以 80% 是 800,000。固定大小和百分比算出同一个 token 数时，只算一个大小。新安装的起始值是 `128K, 192K, 256K, 512K, 768K, 80%`。

<a id="one-zh"></a>
## 一次检查的步骤

上面三种触发走的是同一步骤。

```mermaid
flowchart TD
  done["一轮对话结束"] --> which{"这次为什么检查"}
  which -->|"手动检测"| hand["手动检查"]
  which -->|"压缩次数变高"| compact["压缩检查"]
  which -->|"到达新的长度，且未超上限"| size["长度检查"]
  hand --> questions["隐藏的检查对话写出问题"]
  compact --> questions
  size --> questions
  questions --> answers["每个问题从同一个保存点回答"]
  answers --> report["检查对话写出报告"]
  report --> saved["保存报告，并显示在徽章上"]
```

1. 打开一个隐藏的检查对话。编号以 `harness-inspector-` 开头。模型用设置里的那个；模型留空时，用这个会话自己的模型。思考深度留空时，跟随服务商的默认值，请求里不带这个字段。
2. 按设置的数量要问题，每个问题带一句依据。问题写多细、难度、额外要求都来自设置。问题和依据按当前 Web 界面语言来写。客户端还没有报过语言时，用英语。回复不是要的 JSON 时，插件再问一次。仍然没有问题，检查就停，面板上会说没有写出检查问题。
3. 每个问题打开一个隐藏的回答对话。编号以 `harness-probe-` 开头。检查一开始，插件把主对话读一次，并把那个位置冻成 `checkpointSeq`。这一轮的每个回答对话都切在这同一个位置上，主对话后来新增的消息不会挪动这个快照。自动检查冻结的是刚刚结束的这一轮：这一轮在日志里还开着时，用最后一条已保存的事件；这一轮已经结束时，停在那一轮结束的位置。手动检查冻结最近一个已经开始的位置。每个探针都是从实时日志启动的，所以它们开始的时间可能稍有前后。报告会记下 `checkpointSeq`、分叉继承了多少条事件，以及每个探针的开始时间和相对检查开始的间隔。这个启动时间差是预期内的。回答只取探针在自己这条问题之后写出的文字。继承来的旧助手消息不会拿来当回答。探针没有写出新文字时，检查就停，面板上会说这个探针没有写出新的回答。回答用这个会话的模型。
4. 把问题和回答送回检查对话，请它写报告：一个状态、发现、结论和下一步建议，语言跟界面一致。回复不是要的 JSON 时再问一次。仍然不是，面板上会说没有写出检查报告。
5. 报告按下一个编号保存，例如 `#020`，并显示在徽章上。保留方式不是**保留并允许打开**时，活动代理会关掉。已保存的报告两种情况下都还在。

插件记住 Web 客户端最近一次报来的界面语言。手动检测把语言放在这次请求里。自动检查用记住的那个。

<a id="where-zh"></a>
## 结果出现在哪里

还没有任何报告时，输入栏徽章写着**还没检查**。手动检测进行中时，写着**正在检查**。有报告之后，徽章显示那份报告的状态。

![输入栏上最近一次检查的徽章。](docs/images/zh/dock-badge.png)

*最近一份报告收成输入栏上的一枚徽章。*

点徽章打开卡片。卡片上有状态和报告编号；这个会话的额外非缓存 token 已经到顶时，还有那条提示；然后是短摘要、最多两条发现标题、这次为什么检查、问题数量、额外非缓存 token 占比、实际缓存命中率，以及估算的额外推理费用。**手动检测**开始一次手动检查。**查看全部检查记录**打开历史。按 Escape，或点卡片外面，卡片会关上。

![报告展开后的卡片。](docs/images/zh/dock-card.png)

*同一枚徽章点开之后。这个配置档的额外非缓存 token 已经到顶，所以卡片写明按长度触发的自动检查先停着。手动检测和压缩报告仍然会跑。*

历史列出这个会话的每一份报告，新的在前。一行是报告编号和触发原因。点开一行可以看到问题、回答、发现；保留方式留下了代理时，还有打开那些对话的按钮。历史默认在「聊天」和「轨迹」旁边的标签里。设置里可以把同一块面板改到右侧边栏。

<a id="settings-zh"></a>
## 设置

打开**设置**，再点**注意力检测**。这一页是整个配置档共用的。改完用**保存**。

![注意力检测设置，从模型到长度框。](docs/images/zh/settings.png)

*模型、长度框、压缩后检查，以及手动检测开关。框里的数字是这个配置档上次保存的值。新安装的起始值是 `128K, 192K, 256K, 512K, 768K, 80%`。*

![对话保留、报告清理和额外非缓存 token 上限。](docs/images/zh/settings-lower.png)

*历史放在哪里、内部对话和已保存的报告留多久，以及额外非缓存 token 上限。*

| 设置 | 起始值 | 检查时怎么用 |
|---|---|---|
| 开启检查 | 开 | 关掉之后，自动报告和**手动检测**都不跑。 |
| 发现问题时 | 只记录 | **只记录**保存报告，下一轮请求不变。**给出建议**把建议写进报告，请求仍然不变。**下一轮提醒**在下一轮之前放上这份报告里的建议。会话不会被暂停或停掉。 |
| 检查使用的模型 | 这个会话的模型 | 检查对话用这里的模型和思考深度。列表与会话的模型选择器相同。 |
| 对话到达这些大小时 | `128K, 192K, 256K, 512K, 768K, 80%` | 可以写出报告的那些大小。见[什么时候会检查](#when-zh)。 |
| 上下文压缩之后 | 开 | 新的压缩摘要可以写一份报告。 |
| 手动检测时 | 开 | 关掉之后，自动检查照常跑，**手动检测**停。 |
| 问题写多细 | 标准 | 标准、简略或严格。标准覆盖长对话可能丢掉的已加载说明。简略让每个问题保持短。严格盯着最容易偏离的那条说明。 |
| 额外要求 | 空 | 加在写问题的提示后面。 |
| 问题难度 | 混合 | 简单偏向短的常规检查。混合把回忆检查和行为检查放在一起。严格偏向冲突检查。 |
| 问题数量 | 3 | 1 到 8 的整数。 |
| 写报告的说明 | 空 | 留空时，问的是回答有没有表现出上下文偏离或注意力丢失。填了别的文字，就换掉这一句。状态仍然必须是下面三个标签之一。 |
| 检查结果显示在哪里 | 顶部会话标签 | 顶部会话标签，或右侧边栏。 |
| 检查对话保留多久 | 用完即关 | 见[内部对话](#hidden-zh)。 |
| 删除旧的检查报告 | 开，7 天 | 见[报告保留多久](#keep-zh)。 |
| 自动检查的额外非缓存 token 占比 | 0.05 | 见[额外非缓存 token 上限](#cap-zh)。 |

设置页还会显示写问题用的提示，以及写报告用的提示。两处都写明：文字跟随当前界面语言，状态仍然是那三个固定标签之一。

**风险升高时再检查**和**风险变化时调整问题**不在这一页上。它们没有确定的检查方式：没有风险怎么算，也没有改问题的规则。配置档里已经存过这两个值时，仍然可以读进来。它们不会改变一次检查。

<a id="report-zh"></a>
## 报告

每份已保存的报告有编号、时间、触发原因（`manual`、`compaction`，或 `128K`、`80%` 这样的大小）、上下文被压缩过几次，以及一个状态。提示要求状态是 `正常`、`建议关注`、`存在偏离` 三者之一。界面把它们显示成**正常**、**建议关注**或**存在偏离**。英文界面则显示成 Normal、Needs attention、Did not follow the instructions。

每个问题的正文有：

- 问题
- 当时对话给出的回答
- 对照的项目说明

然后是发现（每条有标题和说明）、结论，以及下一步。报告还记下会话模型、问题数量、额外非缓存 token 占比、实际缓存命中率，以及估算的额外推理费用。它会存下这一轮实际发出的检查问题提示词和报告提示词，以及提示词版本 `probe-strategy-v1`。之后再改设置，不会改写这两段已经记下的文字。冻结过检查点时，还会记下 `checkpointSeq` 和精确切点 `{ kind: 'exact', atSeq }`。报告还会对照探针分叉与主会话在该检查点上的系统提示和工具 schema，记下是否一致或具体差异，并且始终把 `inputEqual` 记为 false，避免把不一致当成同一有效输入。**导出这一轮**带上同样的字段。美元数字是按标价估算的，不是账单。模型信息里没有价格，而且这个模型不是 DeepSeek Flash 时，估算会标明价格未知，而不是套用 Flash 标价。没有用量数字时，显示**还没测到**。

报告存在配置档的 `dsh-auto-harness/reports.json`，旁边是 `status.json`。文件写成只有所有者可以读。这个文件读不出来时，它会留在原地，会话里会说已保存的报告读不出来。插件不会用一份空记录把它换掉。**导出这一轮**下载一份报告。**导出检查记录**在设置页。

<a id="hidden-zh"></a>
## 内部对话

检查对话和回答对话是 DSH 的子代理会话，所以不会出现在左侧会话列表里。检查对话的名字是 `harness-inspector-…`。回答对话的名字是 `harness-probe-…`。

| 保留方式 | 结果 |
|---|---|
| 用完即关 | 默认。报告保存后，检查和回答的活动代理会关掉。检查先失败时，这些活动代理也会关掉。已保存的报告还在。关掉代理不会删掉会话文件。DSH 的会话存储没有删除方法，所以这些文件会留在磁盘上。没有打开按钮。 |
| 保留并允许打开 | 代理保持打开。报告上有一句说明，以及**打开检查对话**，再加上每个回答的**打开回答对话**。回答多于一个时，这些按钮会带编号。 |
| 全部保留 | 报告里还会记下快照编号、内部会话编号、检查模型、思考深度和问题数量。活动代理仍然会关掉，所以没有打开按钮。 |

![调试保留的报告，带说明和两个打开按钮。](docs/images/zh/report-open.png)

*一份可以打开的报告。说明在**打开检查对话**和**打开回答对话**的上面。*

那句说明是：调试模式下留下的内部对话；检查对话里是这一轮的问题和报告；回答对话里是当时的对照回答。

**打开检查对话**和**打开回答对话**会先准备那个内部会话，再把它显示到主对话里。打不开时，历史里写**打不开这个对话**，并带一句短原因。浏览器控制台会在 `[dsh-auto-harness]` 下面记下同一次失败。

<a id="cap-zh"></a>
## 额外非缓存 token 上限

按长度触发的自动检查，会在检查对话和回答对话上多花 token。上限拿这个会话已经花掉的额外非缓存 token，去除以当前对话的长度。缓存读取不计入这笔用量。它不是美元预算。报告超出最近 32 份，或者旧报告被删掉之后，这笔已花的用量仍然算在里面。长度是已经发送的字节数除以 4，再四舍五入，并且至少为 1。比例达到上限后，后面的长度检查会跳过。

起始上限是 `0.05`，也就是百分之五。`0` 表示不限制自动检查。这个字段可以填 `0` 到 `1`。

上限用完之后，压缩报告仍然会跑。**手动检测**也仍然会跑。输入栏的卡片和历史会写明：按长度触发的自动检查先停着，压缩检查和手动检查仍会跑。还想按长度检查时，到设置里把上限调高。

报告、输入栏卡片，以及会话面板上方三项，都显示**最近一次检查**：这次的额外非缓存 token 除以对话长度（`prefixBytes / 4`）、对照回答提示词的缓存命中率（`cacheRead / (input + cacheRead + cacheWrite)`），以及这次检查的标价估算（含缓存读取）再除以同一长度的输入标价。估算会标明价格来自模型信息、已公布的 Flash 标价，还是未知。自定义模型不会被当成 Flash 来计价。缓存读取和输出的标价不同，所以费用占比可以高于非缓存 token 占比。上限/预算那一行另外显示**本会话累计**：这个会话已花费的检查 token 除以当前对话长度，并带上设定的上限——也就是按长度自动检查用的那个比例。

<a id="keep-zh"></a>
## 报告保留多久

**删除旧的检查报告**默认开启，保留 7 天。插件在启动时，以及大约每小时，删掉比这个天数更旧的已保存报告和状态记录。天数是 1 到 3650 的整数。关掉开关后，这些文件保持原样。

这项清理不删除内部会话文件，也不删除会话目录。DSH 的会话存储可以创建、打开、刷盘、查看和列出会话，不能删除会话。JSONL 会把日志留在原地，SQLite 也写明会话不能删除。这个插件不会去清这些文件。活动代理开着多久，由上面的保留方式决定。

<a id="install-zh"></a>
## 安装

在运行 DSH 的机器上，直接从 npm 将插件安装到 Web 配置档，然后检查配置：

```sh
dsh plugin --profile web add @tensuuai/dsh-auto-harness
dsh --profile web --dump-config
```

导出的配置里应有一层 `# == dsh-auto-harness`。然后启动 Web；如果 Web 已经在跑，重新启动它。打开**设置**，侧栏里有**注意力检测**。同一个插件会在输入栏显示徽章，并在会话里显示报告。

这个包里的 `cordis.patch.yml` 只负责插入插件。不要改配置档自己的补丁文件。

<a id="dev-zh"></a>
## 开发

在仓库根目录下使用 Node.js 22 运行以下命令：

```sh
npx tsc --noEmit
node --import tsx --test tests/**/*.test.ts
```
