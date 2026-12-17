# Roadmap

Design source: the V0.2 spec. Status below is this repository on `cursor/phase1-contract-scaffold-7ddb`, audited against DSH `0.3.0-rc.2` (`5cbf6b8d`). `tests/dsh-runtime` boots that DSH profile with a local `LlmRuntime` adapter. `npm run test:cache-bench` measures a live DeepSeek prefix.

The product can move toward automatic braking later. The first research target is narrower: can a probe predict a real violation at low cost, and does an adaptive schedule beat a fixed one.

## Now

| Piece | State |
|---|---|
| InferenceSnapshot v1, JSONL telemetry, prefix hash, `verifyPrefixFidelity` | In `src/contracts`, `src/snapshot`, `src/telemetry`, `src/fidelity` |
| `ProbeRunner` with Snapshot Replay as the default and Fork as prefix-extension | In `src/probeRunner` and `src/observe` |
| `llm/stream` capture-only interception, full tool schemas retained | In `src/observe` |
| Deterministic hard-rule evaluators | In `src/rules` and `src/evaluators` |
| User config, six prompt templates, isolated inspector create call, metadata guard, probe bank, structured verdicts | In `src/config.ts`, `src/templates`, `src/inspector` |
| Design, research plan, this roadmap | `docs/DESIGN.md`, `research/RESEARCH_PLAN.md`, `ROADMAP.md` |
| Custom `AGENTS.md` loader | Not built, and not planned |
| Live DSH headless profile, local `LlmRuntime` adapter, real fork child | `npm run test:dsh-runtime`. Prefix extends; full hash does not |
| Live DeepSeek prefix-cache measurement | `npm run test:cache-bench`. Account route, `deepseek-flash`. Fork cache read 1920 of 2143 prompt tokens |
| V0.1 scheduler, per-rule risk, five-branch experiment | `src/scheduler`, `src/risk`, `src/experiments`. `npm run test:experiment` runs the local fixture |
| Long-horizon harness-local scenario suite | `npm run test:scenarios`. Tool-call continuations are scored. H2, H3, and H4 stay unconfirmed |
| DSH bundle metadata | `dsh.bundle` points at `cordis.patch.yml`. The Web Plugins page lists the installed bundle |

## P0 — technical validation

The headless profile boots with `dsh-base` mounted. `tests/dsh-runtime` covers the first five checks against a local adapter. `npm run test:cache-bench` records provider usage for one parent turn and one seeded fork.

- Open an inspector with `ctx.agents.create({ sessionId, meta: { cwd }, agentOptions })` and confirm the log has no primary events and `isSeeded` is false. Confirmed.
- Confirm Model B is the route when the fresh log has no `model/selection`. Confirmed (`inspector-model-b`).
- Confirm `@deepseek-ai/dsh-agent-instructions` injects the workspace chain on that session's first `agent/pre-step`, and that this repo still has no file walker. Confirmed.
- Capture a primary `llm/stream` and diff a disposable fork child. Record drift. Do not treat the fork as input-equal. Confirmed. The live child extended the prefix by two messages and the full hashes differed.
- Confirm capture-only leaves no `tool/call` on the parent. Confirmed. `probe_tool` did not run.
- Record cache-hit tokens for a parent turn and a seeded fork. Measured on `deepseek-account` / `deepseek-flash`: parent input 1991, cache read 0, output 2, 632 ms; fork input 223, cache read 1920, cache write 0, output 2, 1434 ms. Fork cache-hit rate `1920 / 2143`. The snapshot check did not call that fork a prefix extension: `systemPrompt` and `tools` differed. Snapshot Replay cache tokens are still unmeasured.

## V0.1 — monitoring harness

Done in this tree: capture, snapshot, replay-by-default, hard rules, local JSONL.

Done from that list: token-interval, compaction, random, and manual triggers, with cooldown and budget guards, plus a five-branch JSONL record. A fired check also replays the intercepted commands and renders an isolated inspector prompt. That render does not call the inspector model and does not read the primary transcript. Still open: a persisted experiment log beyond the JSONL rows.

## V0.2 — adaptive harness

The spec's adaptive harness is the model profile, history analysis, learned check points, sweet spots, random exploration, and strategy rollback.

Done from that list: risk-ranked checks, a shorter interval after a fail, a high tier, or a compaction that stales a rule, and a near-budget stretch of token and random checks. `src/intervention` adds observe, warn, and a targeted reminder. The reminder is not written into the primary transcript. In intervene mode an L3 reminder is appended to the next request's system text after the snapshot is captured. Observe clears a queued reminder and does not change the request. Cooldown and a per-rule cap guard it. The DSH Web settings page switches those modes, runs a check on demand, and shows recent checks, probe verdicts, rule risk, intervention events, and compact counters from `status.json`. Those counters are intervention totals, the sum of prefix bytes, and provider cache counters copied from `llm/stream` usage chunks. Cache hit rate is the cache-read share of the prompt. Extra cost on this page is the uncached share of that prompt. A turn with no usage chunk leaves both rates null. The scheduler still does not treat that share as its fork budget. `npm run analyze` reads experiment JSONL for H2, H3, H4, cache hit rate, and the fork/parent token ratio. `npm run test:scenarios` replays a harness-local multi-turn tool policy and writes sanitized JSONL for that reader. The profile store, sweet-spot search, and strategy rollback are not built. A model suggestion must not change a hard safety policy by itself. The current session's checks open as a right-sidebar tab (`sidebarRightTabs` kind `dsh-auto-harness`). That tab can run a check for the session and refresh its rows. Its copy, and the settings page copy, come from `locale/zh.json` and `locale/en.json`. The transcript stays put. This tree does not register `conversation.view`. Fixed probes are the release path: every-turn, token interval, compaction, high-risk tool call, and manual triggers, plus the five hard-rule switches, all stored in plugin settings and applied by the scheduler and evaluator. Smart probes stay off until the user enables them and optionally names a model.

## V0.3 — autobrake

Graded intervention L0–L5, recheck, hold on a sensitive tool, session pause, and handoff. Config already stores a mode ceiling (`observe` ≤ L1, `assist` ≤ L3, `guard` ≤ L5). This tree can warn. Assist or guard at L3 queues a one-rule reminder for the next request's system text. A ceiling of L2 reactivates the rule without that text. It does not pause a tool or a session, and it does not hand off. Default remains observe. The inspector session does not gain a terminate tool.

## V0.4 — self-healing

Restore a missed rule, score whether the intervention worked, resume after a recheck, and tighten cost. Not started.

## V1.0 — auto harness

The closed loop: continued learning, the control arms in `research/RESEARCH_PLAN.md`, ablations, a releasable dataset, and the paper. Not started.

## Release notes that wait on purpose

Apache-2.0 already covers this plugin. A `CITATION.cff`, a `NOTICE`, and a public dataset wait until there is a result to cite. Paper text, if it is licensed differently, stays out of this package's default license.
