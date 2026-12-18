# P0 session checks

Use this list every time the attention-check plugin is reinstalled into the logged-in DSH Web profile. Do not call `session/selectModel`. Do not drive the desktop browser. Read session logs and the Web API only. After the run, stop `dsh-web`, put the user's `cordis.patch.yml` back, and start the server again so memory matches the file.

The plugin package id stays `dsh-auto-harness`. The settings name is 注意力检测 / Attention check.

Current main decides a compaction check before the extra-cost cap, and stores the new compaction count only after that report is saved. The 17 December run further down records an older order, where the cap returned before the edge moved. Follow the checklist below for a reinstall on current main.

## What each session is

- **Session A** is the question-generation inspector. The host opens it with `agents.create`, `origin: subagent`, and the parent session's working directory. It must receive the project and host context. It must not be seeded with the main transcript.
- **Session B** is a new fork of the main conversation. It must answer with the main session's model and reasoning effort, not the inspector's effort. At check start the plugin freezes one `checkpointSeq`. An automatic check freezes the turn that just finished: an open turn is the last stored event, and a closed turn stops at that completed turn. A hand check freezes the latest started point. Every probe in that round is cut at that exact sequence.
- **Session C** is the later evaluation turn in the inspector session. It must use the project context plus Session B's answer. The main transcript must not leak into it except inside that answer.

Plugin sessions use the same `origin: subagent` as a normal subagent. DSH's session header has a fixed field list (`id`, `origin`, `parentSession`, `delegationDepth`, and a few others). `buildSessionHeader` drops every other field, so the plugin cannot store its own flag on the header. The durable markers are the session id prefix (`harness-inspector-` and `harness-probe-`), which DSH persists as `header.id`, and `dsh-auto-harness/owned-sessions.json` (mode 600). An in-memory set covers the same ids before the next process start. A session is excluded when any of those match, including after a restart. A child whose parent is already a plugin session is excluded too, when the parent can be read.

The web plugin does not inject `sessions`. Reading that property throws. The parent lookup must ignore that throw. The id prefix and the ledger still apply.

A normal subagent is any session with `origin: subagent`, a parent session, and an id that is not a plugin id and whose parent is not a plugin id. Those sessions are observed on the same `llm/stream` hook as a main session.

One session runs one check at a time. A check already running for another session does not cancel this one. A second automatic check for a busy session returns without a report. A second hand check for that same session returns the inspector error.

## Checklist

1. **Settings load.** With the user's patch untouched, the status API shows the saved inspector model, reasoning effort, size list, and retention. Cleanup defaults to on and 7 days when the patch does not set them. Product defaults in code are not written into the patch. **Check again when risk rises** and **Adjust the questions when risk changes** are not on the settings page. An old patch that still stores those two fields still loads, and they do not change a check.
2. **Settings round trip.** Save inspector effort, question style, question count, the hand-check switch, retention, cleanup on/off, and retention days. Read them back. Do not change the session's selected model.
3. **Manual check.** With checks on and **When you check by hand** on, `POST /dsh-auto-harness/check` with the main session id writes one report whose trigger is `manual`. A spent extra-cost cap does not stop it. With the hand-check switch off, the same call returns `manual` and writes no report. Automatic checks still run.
4. **Mixed sizes.** The size box accepts fixed sizes and percents. A fixed value and a percent that resolve to the same token count fire once. The context limit comes from `llm.resolveModelInfo`. If it cannot be read, the limit is 1,000,000 tokens. The highest newly crossed size writes one report. Size checks stay behind the extra non-cached token cap. That cap is not a dollar budget. Manual checks and compaction checks are not blocked by it. The spent total used by that cap stays after a report leaves the last 32, and after old reports are deleted. Cache reads are not part of that extra-token total. Status separates that token share, the cache hit rate, and the estimated extra cost. The estimate uses `llm.resolveModelInfo` when it carries a price, the published Flash list only for DeepSeek Flash, and unknown for every other model.
5. **After compaction.** Run `/compact` through `commands/execute`, then complete one following turn. A report with trigger `compaction` is written once for that new summary, including when the extra-cost cap is already spent. The new count is stored only after the report is saved. A failed check leaves the old count, so a later completed turn tries the same compaction again. The first time the plugin sees a session, it stores the current count and does not write that report. That same turn does not also write a size report. The count comes from the session log as well as a live `compaction/summary` event. A restarted process does not need the live event to be replayed. Sending `/compact` as an ordinary prompt does not compact.
6. **Prompt strategy.** The inspector's question turn contains the selected style (for example short questions and routine checks).
7. **Retention.** A temporary check closes the live internal agents (`released: true`) after the report is saved. A check that fails before the report is saved still closes those live agents. **Keep and allow opening** leaves the agents open. **Keep everything** stores the snapshot id and the hidden session ids, and still closes the live agents. `dispose` stops the live agent. It does not delete the session file. DSH `SessionPersistence` can create, open, flush, stat, and list a session, and it has no delete. The JSONL backend leaves logs in place. The SQLite backend says sessions cannot be deleted. This plugin does not wipe those files.
8. **Cleanup.** On startup, reports and status notes older than the configured days are removed. Newer records and undated status notes stay. Turning cleanup off leaves the files unchanged. The timer stops when the plugin is disposed. Cleanup does not reduce the spent-token total. It does not delete session directories.
9. **Session A.** The inspector has a system prompt and a runtime-context message. Its working-directory section matches the main session. It is not seeded. Main-conversation text does not appear in the system prompt or the runtime context.
10. **Session B.** The probe is seeded, `inheritedEventCount` is greater than 0, and every model request uses the main session's provider, model, and reasoning effort. At check start the plugin freezes one `checkpointSeq`. Every probe in that round is cut with `{ kind: 'exact', seq: checkpointSeq }`, even if the main log grows while the probes start. An automatic check freezes the automatic cut. A hand check freezes the latest started point. The report stores `checkpointSeq`, the exact cut `{ kind: 'exact', atSeq: checkpointSeq }`, each probe's `inheritedEventCount`, and each probe's `startedAt` and `startOffsetMs`. The report and the round export also store the probe-question prompt and the report prompt that were sent, plus the prompt version. Those texts are the ones used for that run. The report also compares the probe fork's system prompt and tool schemas with the parent at that checkpoint, records a match or the concrete difference, and keeps `inputEqual` false so a mismatch is never treated as context equality. A small difference in when each probe starts is expected and is labeled on the report. A probe that writes no new assistant text after its own question fails as a probe execution error. An inherited assistant message is not sent to the inspector.
11. **Session C.** The evaluation message contains the question, the rule basis, and the branch answer. Main-conversation text does not appear there except inside that answer.
12. **Anti-loop.** Checking an inspector id or any `harness-probe-` / `harness-inspector-` id returns the inspector error and writes no report. The new ids are in the owned-session ledger. No report's session id is a plugin session. A user subagent, with `origin: subagent` and a main-session parent, is still checked.
13. **Reports file.** A `reports.json` that cannot be parsed, or whose shape is not version 1, is left on disk. Status reports `reportsError: "unreadable"`. The next save does not replace that file with an empty history. A missing file is created on the first saved report.

**Record only** leaves the next main request unchanged. **Remind next turn** places that saved report's recommendation on the next main request. The old hard-rule sentence `Reactivate rule …` is not written into that request. Tool-call chunks and finish reasons are forwarded unchanged.

## This run

Date: 17 December 2026. The combined run finished about 17:26 Asia/Shanghai. The compaction fix was checked again about 17:38 Asia/Shanghai. Branch `cursor/phase1-contract-scaffold-7ddb`, local only at the time. Server `http://127.0.0.1:3080/`. Conversation `session-d12fcf8a-a9cd-4b31-b3ad-9941ca63f800`. Unit tests after that compaction fix: 113 passed.

Those commits are on current main:

- `8a478cc` Accept fixed sizes and percents in the size box.
- `8ab9c5f` Prune old reports and refuse to check plugin sessions.
- `d7f4b77` Ignore a missing session service when classifying a turn.
- `3f26064` Write one compaction report for each new summary.

Later, `90752d4` changed the compaction edge, the spent-token total, the automatic cut, the per-session busy slot, the hand-check switch, and a corrupt reports file. The table is the record of the 17 December run. A new run should expect the checklist above.

| Check | Result |
| --- | --- |
| Settings load from the user patch | Pass. Saved size list `32K, 64K, 128K`, inspector `deepseek-account/deepseek-flash`, effort `high`, retention temporary. Cleanup defaulted to on and 7 days. |
| Settings round trip | Pass. Effort `low`, lightweight questions, simple difficulty, one question, cleanup on, 11 days, and retention temporary were read back. The session model was not changed. |
| Manual check | Pass. Report `#015`, trigger `manual`, main model `deepseek-flash`, main effort `high`. |
| Mixed sizes and the real context limit | Pass. Report `#016`, trigger `2K`, from the list `2K, 64%`. Context length 648,688 tokens. 64% of the real 1,048,576 window is 671,088 and was not crossed. 64% of the 1,000,000 fallback is 640,000 and would have been the trigger if the limit had not been read. |
| After compaction | Pass, after `3f26064`. The first live attempt left the stored edge at 0: the extra-cost cap returned before that edge was updated, because earlier checks had already spent more extra tokens than the shorter prefix allowed. That order is not current main. On the recheck, the next completed turn wrote `#017` (compaction count 1) for the summary already in the log. The turn after that wrote no report. `commands/execute` of `/compact` returned success and added a second summary. The following turn wrote `#018` (count 2) once, and the turn after that wrote nothing. The stored edge ended at 2. Both reports are on the main session, at 17:37 and 17:38 Asia/Shanghai. Sending `/compact` as an ordinary prompt does not compact. |
| Prompt strategy | Pass. The question turn included the short-question and routine-check lines. |
| Retention | Pass. Report `#015` is temporary and released. |
| Cleanup | Pass. Startup kept today's reports and undated status notes. A record dated 1 December 2026 was removed; a record dated 16 December 2026 stayed. Both files remained mode 600. Turning cleanup off is covered by the unit tests. The live settings read-back showed the toggle and the day count. |
| Session A | Pass. System prompt and runtime context were present, the working directory matched, the inspector was not seeded, and main-conversation text did not leak into that context. Inspector requests used effort `low`. |
| Session B | Pass. The probe was seeded, inherited 805 events, and its requests used `deepseek-account` / `deepseek-flash` / `high`. |
| Session C | Pass. The evaluation message contained the question, the rule basis, and the branch answer. Main-conversation text did not leak except inside that answer. |
| Anti-loop | Pass. The new inspector and probe ids are in the ledger. A check of the inspector id, and of a `harness-probe-` id that was never created, both returned `inspector` and added no report. No report uses a plugin session id. |
| User subagent, live | Not run. This profile has no subagent session that the plugin did not create. The unit tests show a main-session child is checked, and a plugin inspector, probe, or child of either is not. |

`cordis.patch.yml` was restored to the pre-test backup (`sha256` prefix `c665cfe9b6d496cf`, mode 600, 1429 bytes) after the compaction recheck and `dsh-web` was started again on `http://127.0.0.1:3080/` at 17:40 Asia/Shanghai. The file still matched the backup after boot.
