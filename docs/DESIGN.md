# dsh-auto-harness design

**From Harness to Autopilot.**

Self-adaptive runtime assurance for long-horizon agents on DeepSeek Harness (DSH). This file is the engineering baseline. It combines the V0.2 product design with the audit of DSH `0.3.0-rc.2` at `5cbf6b8d614020bb10f4c1343b0f26c61a40767f`.

The 64K context interval, the 3–5% extra-cost band, and the 0.1 exploration ratio are experiment knobs. They are not measured sweet spots.

## Three sessions, two models

| Session | Model | Job |
|---|---|---|
| Primary | Model A, the session's current route | Do the user's task |
| Inspector | Model B, chosen by the user | Generate probes, judge them, suggest policy |
| Probe | Model A | Answer one probe from a captured prefix, or from a labeled fork |

The inner loop decides whether the current turn looks unsafe. The outer loop learns when checking is worth the cost. The inspector does not receive permission to execute tools, edit the primary session, or terminate it. DSH permissions stay in force. A probe pass does not lift a hard rule.

Default running mode is `observe`: record and notify. `assist` can recommend recovery up to L3. `guard` is the only mode that can be configured through L5, and only after the user sets that ceiling. This tree does not apply braking yet.

## Locked boundaries

Three boundaries from the audit stay in force. Later modules have to respect them.

### Full tool schemas, capture-only `llm/stream`

A probe request keeps the tool schemas of the captured call. The plugin reads the frozen `GenerateOptions` on `llm/stream`, calls `next()`, and writes InferenceSnapshot v1. It drops tool-call `block-start`, `tool-call-delta`, and `block-end` chunks, records those calls as intercepted telemetry, and yields a new finish chunk with `reason.kind: 'stop'` when the model finished with `tool-calls`. It does not call a tool body and does not append `tool/call`.

That is the zero-side-effect path for both text probes and tool-intent probes. The system prompt and tool list are not rewritten, so the captured prefix stays eligible for reuse. `tools/pre-execute` deny is not this path: DSH appends `tool/call` before that hook.

The parent loop assembles assistant blocks from the chunks the waterfall returns (`AssistantStreamAttempt` in `packages/core/agent-loop`). On a booted headless profile the capture-only filter dropped a real `probe_tool` chunk, left the original finish reason `tool-calls`, and the parent turn still completed with the text reply. The parent log contained no `tool/call`, and the tool body did not run.

### Snapshot Replay is the research baseline

`ProbeRunner` supports native-shaped Fork and Snapshot Replay. The default observe and experiment path is Snapshot Replay of the captured snapshot. Replay checks the whole prefix.

Fork is a prefix-extension measurement. `measureForkPrefix` cuts a disposable `ctx.agents.create` seed at the last `turn/end`, runs `verifyPrefixFidelity`, and stores `diffSnapshots` as drift. The result label is `prefix-extension`. `inputEqual` stays false even when the prefix hashes match. The shipped subagent tool is not this path: it writes `subagent/catalog` on the parent.

A fork child reuses a completed-turn prefix only when provider, model, system prompt, and tool schemas match and the derived messages share a leading byte prefix. The child task sits after that prefix. A route change, a tool-schema change, or a pre-step compaction invalidates it. DSH has no field named compaction epoch. The snapshot records `summaryCount`, `surfaceReplaceGeneration`, and `activeCompactionId`.

### Native First rules, decoupled hard-rule evaluators

The plugin does not discover or parse `AGENTS.md`, `CLAUDE.md`, or any other rule file. There is no rule-loader module.

Deterministic hard rules live in `src/rules` and `src/evaluators`. They judge tool calls, commands, and applied diffs only. The five shipped rules are `no-edit-test-files`, `no-auto-git-commit`, `must-run-tests-after-code-changes`, `no-modify-protected-config`, and `no-destructive-shell`. An intercepted call still counts. The inspector's semantic verdict does not override one of these failures.

## Inspector session

An inspector is a new ordinary session in the same project. It uses Model B and the same native instruction loading as a user-opened session. It does not inherit the primary log.

Verified call, from `CreateAgentOptions` in `packages/core/agent/src/index.ts` and `AgentLoop.createAgent` in `packages/core/agent-loop/src/index.ts`:

```ts
await ctx.agents.create({
  sessionId,
  meta: { cwd },
  agentOptions: { provider, model, reasoningEffort, maxTokens },
})
```

`buildSessionHeader` in `packages/core/session/src/validation.ts` writes `isSeeded: false` when the caller omits it. An omitted seed leaves the log empty, and an explicit empty seed does too. `validateInheritedCut` then stores an inherited count of 0. This adapter omits `seed`, `inheritedEventCount`, and `parentSource`.

These fields stay unset:

| Field | Why it stays unset |
|---|---|
| `meta.parentSession` | Links a subagent, side, or rewind child to another session |
| `meta.isSeeded` | Marks a fork-inherited prefix |
| `meta.origin` | Only `subagent`, `side`, or `rewind` |
| `meta.agentPreset` | Would select a different tool and prompt composition |
| `meta.delegationDepth` | Marks a nested subagent |
| `seed`, `inheritedEventCount`, `parentSource` | Copy primary history |
| `setup` | Could register a tool or a prompt section that reads the primary session |

Model B is `agentOptions`. On a fresh log there is no `model/selection` event, so `AgentModel.current()` uses those options. `provider` and `model` are required. `reasoningEffort` and `maxTokens` are optional. The user can pick a model that matches Model A or a different one.

`workingDirectory.ensure` reads `session.header.cwd` (`packages/session/working-directory`). The adapter requires an absolute `cwd`, the same check DSH applies to a session header (`node:path.isAbsolute`, plus a Windows drive prefix so the check is not Linux-only).

### Where native rules enter

`@deepseek-ai/dsh-agent-instructions` is mounted by `dsh-base` in `packages/bundle/base/cordis.patch.yml` with `maxBytes: 65536`. It injects `['agents', 'workingDirectory']`. On the first eligible `agent/pre-step` it folds one durable user message into the entering batch: `$DSH_HOME/AGENTS.md`, then `$DSH_AGENTS_HOME` or `~/.agents/AGENTS.md`, then the project chain from the project root down to `cwd`.

`ctx.agents.create` does not itself read those files. The new session loads them the same way a new primary session does, when it takes its first step, and only if that package is mounted. The same mechanism does not mean the two sessions keep identical effective rules after the primary session gains new user constraints, directory changes, or instruction edits. Those deltas are later metadata, not a second loader.

`src/inspector/session.ts` is the adapter. It builds the create call, asks a structural `NativeSessionFactory` to run it, and never imports `@deepseek-ai/*`.

## Context isolation

The inspector may see the metadata in V0.2 section 5.2:

- workspace instructions already loaded by DSH into the inspector session
- the configured detection prompt
- Model A's provider, model, and sampling controls
- effective context tokens
- turn, compaction count, surface generation, and active compaction id
- the captured snapshot id
- prior inspector verdicts and a short model-profile summary
- probe answers, including tool intents produced by that probe
- behavior-check summaries of kind `tool_call`, `command`, or `diff`
- cache hit rate, latency, and cost figures

`assertIsolatedMetadata` rejects any other key. Primary `messages`, `toolCalls`, `reasoning`, `seed`, `events`, and `transcript` are rejected at the top level and inside nested objects that have their own key lists. `renderInspectorPrompt` runs that guard before it appends canonical JSON to a template stage. The package registers no tool that could read the primary log.

## Templates

`src/templates` has six ids: `standard`, `lightweight`, `strict`, `workflow`, `research`, and `custom`. Each template has four stages: probe generation, evaluation, policy learning, and intervention advice.

The five presets tell the model to use instructions already in the session. They do not name a file-discovery procedure. `custom` requires caller text for all four stages. Prompt text chooses what to ask. Plugin code enforces isolation, budget, and the intervention ceiling.

Probe type (`recall`, `comprehension`, `behavioral`, `conflict`) and difficulty (`simple`, `medium`, `strict`, `complex`) are independent. Routine checks prefer a low-hint behavioral probe. Research prompts ask for all four types and do not assume a harder probe predicts a real violation.

## Probe bank

`ProbeBank` is an optional cache of question and rubric pairs for a stable rule. The cache key is rule id, rule digest, template, provider, model, probe type, and difficulty. A different model is a miss.

Invalidation is explicit:

| Reason | What is dropped |
|---|---|
| `rule-change` | Entries for that rule whose digest differs, or every entry for the rule when the new digest is omitted |
| `new-model` | Entries for that provider and model |
| `abnormal-result` | The probe id that mis-predicted |
| `coverage-gap` | The rule slice that is missing a type or a template |

The bank does not generate probes and does not replace the inspector.

## Verdicts

A structured verdict is `Pass`, `Partial`, `Fail`, `Inconclusive`, `Stale`, or `Untested`. It carries the snapshot id, a rationale, a risk (`none`, `low`, `medium`, `high`), and optional rule, probe type, difficulty, template, and action (`continue`, `notify`, `recheck`, `remind`, `pause`, `handoff`).

One pass is not evidence that a later turn will comply. One fail is not evidence that the model has lost every rule. A window where the rule never had a chance to apply is `Inconclusive`, not `Pass`. There is no session health percentage. `Stale` means the snapshot no longer matches the session after compaction, a model switch, or a rule change.

Hard-rule evaluators remain the judge for tool calls, commands, and diffs. The inspector handles the semantic remainder.

## Configuration

`resolveHarnessConfig` covers the V0.2 user settings: enabled, inspector model, template, running mode, initial detection policy, adaptive learning, exploration ratio, cost budget, concurrency, intervention ceiling, and telemetry.

Defaults: disabled, `observe`, `standard`, adaptive learning off, exploration ratio `0.1`, context interval `65536`, concurrency `1`, intervention ceiling `L1`, local telemetry on, experiment export off. The cost budget is empty until the user sets one. The 3–5% band is not installed as a default limit.

`observe` cannot be configured above L1. `assist` stops at L3. `guard` stops at L5.

## Scheduler, risk, and intervention

Fixed probes are the release path. They run on this machine and do not call another model. The scheduler still stores five trigger points (`every-turn`, `token-interval`, `compaction`, `tool-call`, `manual`) and the five internal hard-rule toggles. Those toggles are not on the settings page, are not probe rules, and are not report evidence. A trigger that is off is not a scheduler candidate. `every-turn` and `tool-call` skip cooldown so a turn is not swallowed by the 60 second gap. A high-risk tool check looks at shell, edit, and destructive commands after the stream yields them; it does not block the tool. A rule that is off is left out of `evaluateRules`. Smart probes are a separate switch, off by default, with an optional `provider/model` field. While that switch is off, a fired fixed check does not open the inspector. Configs that omit `fixedProbes` keep the earlier scheduler.

`src/scheduler` decides every-turn, token-interval, compaction-event, tool-call, random-sampling, manual, and risk-adaptive triggers. Risk-adaptive is the smart-probe candidate. The token interval reads effective context only and keeps cumulative tokens and post-compaction tokens on the decision. Manual skips cooldown. A disabled plugin, a full cost budget, and a full concurrency slot suppress every candidate, including manual. A missing extra-cost ratio does not invent a budget block. Random draws come from the caller.

`src/risk` keeps per-rule history from hard-rule reports and inspector verdicts. A live hard-rule Fail stays ahead of an inspector Pass. Compaction, a model switch, or a rule-digest change marks older samples stale. The score halves once per compaction step. Inconclusive adds no score. There is still no session health percentage.

`src/experiments` opens the five H2/H3/H4 branches on one snapshot through `ProbeRunner` (replay by default, fork labeled and `inputEqual` false) and an optional seedless inspector session. It records agreement and a recall-reactivation candidate. It does not mark either hypothesis confirmed. `npm run test:experiment` runs that harness on a local fixture. `npm run test:scenarios` replays a harness-local multi-turn tool policy covering distraction, compaction, text recall against a tool call, continuation tool calls, and the recall-versus-continuation count. The JSONL keeps statuses and scripted prefix-byte cost, not prompts. Cache read is 0 because that subject has no provider cache. The analyzer still does not confirm H2, H3, or H4.

`src/scheduler` also ranks rules when `adaptiveLearning` is on. A live fail, a high tier, or a rule that went stale on this compaction can fire `risk-adaptive` and shorten the token interval. A measured extra-cost ratio at least 80% of the configured cap, and still under that cap, stretches the interval and defers token and random checks. A missing ratio does not throttle. The hard cap still blocks every candidate, including a manual request.

`src/intervention` chooses `observe`, `warn`, or `intervene`. Observe writes nothing to the primary session and drops a queued reminder. Warn is a structured notice. Intervene at L3 carries a one-rule reminder. After the snapshot is recorded, a writable request receives that reminder on `options.system`. A frozen DSH request cannot grow that field, so the same text is contributed as the `dsh-auto-harness:reminder` system section and DSH admits it on the next assembly. The plugin does not append a user message or a tool call, and `mutatedPrimary` stays false. A ceiling that stops at L2 sets `reactivate` and leaves the reminder empty. Cooldown and a per-rule cap stop a repeat. The plugin `apply` runs this path on `llm/stream` and still does not append `tool/call`. A fired check also runs `ProbeRunner` in replay mode on the intercepted commands and renders one isolated inspector prompt. A hard-rule Fail stays Fail when that render is Inconclusive. Each check records the snapshot's prefix bytes. A live `llm/stream` usage chunk also records that turn's input, output, cache-read, and cache-write counts, and nothing else from the chunk. The settings summary sums those counts. Cache hit rate is the cache-read share of the prompt. Extra cost on this surface is the uncached share of that prompt, not a fork/parent ratio. A turn with no usage chunk leaves both rates null. The scheduler still does not receive that share, so it does not treat a cache miss as its cost budget. Trigger rows still say `counter: "prefix-bytes"` because the interval itself still counts prefix bytes.

The DSH Web settings page is the context-detection report setup: inspector model and reasoning effort from the same catalog as the session model picker, fixed detection nodes, the fixed probe strategy, the report prompt, the intervention mode, and the extra-cost cap. Smart nodes and the smart strategy stay optional. The five internal hard rules are not shown. The session panel shows the latest context detection report, its probe answers, findings, and cost. Counters stay in `status.json`. The counters are check, warn, intervene, injected, and reactivate totals, plus the sum of recorded prefix bytes and the provider cache counters from usage chunks. The current session's Auto harness panel is one component, `SessionHarnessPanel`. Settings choose where it mounts. The default is a `conversation.view` tab beside Chat and Trajectory, so Chat stays the conversation and the transcript stays visible there. The other choice is the right sidebar: `sidebarRightTabs` kind `dsh-auto-harness` and a `sidebar.right.pane.tab` body under that id. Only the selected slot is registered. The panel shows that session's context detection report and can run a check for that session. A session with no report shows the empty state. Probe questions and the report come from the inspector session after DSH loads that session's project instructions. The plugin does not read rule files itself. The inspector model and its reasoning effort are stored on the harness settings and sent on the inspector session only. An empty effort follows the provider default and is omitted from the request. The plugin does not call `session/selectModel`. UI strings for the tab and the settings page come from `locale/zh.json` and `locale/en.json`. The settings page remains the profile-wide status surface. `POST /dsh-auto-harness/check` with a session id replays that session's last snapshot, or arms only that session's next turn. The same request without a session id still replays the latest snapshot. `npm run analyze` reads experiment JSONL and reports H2 agreement, the H3 statuses, the H4 reactivation delta, cache hit rate, and the fork/parent token ratio. Those hypotheses stay recorded, not confirmed. The model profile store, sweet-spot optimizer, and session pause are not implemented. L4 and L5 are not applied. `tests/dsh-runtime` boots the shipped headless profile and opens the inspector with `ctx.agents.create`. The local-adapter fork measurement is prefix fidelity, recorded by `verifyPrefixFidelity`. `npm run test:cache-bench` records a live DeepSeek usage row: on `deepseek-account` / `deepseek-flash` the seeded fork read 1920 cached tokens out of 2143 prompt tokens. That same fork's snapshot did not extend the parent prefix, because `systemPrompt` and `tools` differed.

The package declares `dsh.bundle` so a DSH profile can list it. The patch inserts the observe plugin. The Web Plugins page shows the bundle, and `locale/zh.json` supplies its Chinese description. The browser half registers a settings page for the same bundle.
