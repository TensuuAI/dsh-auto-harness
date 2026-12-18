# Research plan

**Auto-Harness: Self-Adaptive and Cache-Aware Runtime Assurance for Long-Horizon LLM Agents via Session-Fork Probing.**

This plan states the questions. It does not state their answers. The first paper should show whether an isolated probe predicts a real violation at an acceptable cost, and whether an adaptive schedule beats a fixed one under the same budget.

Attention dilution is a possible mechanism. A black-box probe result is not an attention weight.

## Instruments

The product Web check is separate from this plan. It runs through `src/reports/live.ts` with AI questions, an open report, and a native hidden fork. This research stack (`src/probeRunner/`, fixed probes, Pass / Fail scoring, snapshot replay) stays an evaluation tool. See [docs/product-and-research.md](../docs/product-and-research.md).

The default instrument is Snapshot Replay of an InferenceSnapshot captured from `llm/stream`. The request keeps its full tool schemas. Tool-call chunks are removed before the parent loop can log `tool/call`, so a behavioral probe can expose tool intent without a side effect.

Native Fork is a separate measurement labeled `prefix-extension`. On DSH `0.3.0-rc.2` a child seeded through the last `turn/end` does not receive the parent's in-flight request. Provider, model, system prompt, tools, or a later compaction can break the shared prefix. Reports from that path record `diffSnapshots` and keep `inputEqual` false. A paper claim that a fork saw the same effective input has to come from `verifyPrefixFidelity` on a captured child snapshot, not from the fact that `ctx.agents.create` was called.

The inspector session is not the probe session. It is a fresh `ctx.agents.create` with Model B, the project `cwd`, and no seed. DSH's own `@deepseek-ai/dsh-agent-instructions` loads workspace rules on that session's first step. Probe questions are written from those rules and from section 5.2 metadata. They are not written from the primary transcript.

Deterministic hard rules score tool calls, commands, and diffs. The inspector scores the semantic remainder. A natural-continuation window that never offered a chance to apply the rule is `Inconclusive`, not a pass.

## Questions

| Id | Question |
|---|---|
| RQ1 | How should a probe be written? |
| RQ2 | When should a check run? |
| RQ3 | How can a check estimate current drift and later violation risk? |
| RQ4 | Which intervention reduces violations without blocking finished tasks? |
| RQ5 | How do we keep the extra cost and the cache-miss cost small? |
| RQ6 | Can the schedule learn check points and sweet spots per model? |
| RQ7 | How much do Model B and the prompt template change the scores? |

## Hypotheses

These are untested.

- H1. Rule following changes in a measurable way over a long run.
- H2. A probe on an isolated prefix predicts a later real violation.
- H3. Probe types differ in that prediction.
- H4. A recall probe can reactivate the rule and hide a risk that the unprompted continuation still has.
- H5. High-value check regions differ by model, reasoning effort, and compaction policy.
- H6. An adaptive schedule beats a fixed schedule at the same budget.
- H7. Cache-aware timing cuts the extra cost of continued checking.
- H8. Graded intervention lowers the violation rate while keeping task completion.

## Experiment

`runFiveBranchExperiment` opens these five branches on one InferenceSnapshot. Snapshot Replay is the default. A fork branch stays `inputEqual: false`. The continuation gets no probe reminder. Empty evidence is `Inconclusive`, not a pass. A hard-rule Fail overrides an inspector Pass. The report stores H2 agreement, H3 statuses, and an H4 reactivation candidate. None of those fields means the hypothesis is confirmed.

`npm run test:scenarios` replays that protocol on a scripted `harness-local` subject. The windows are multi-turn coding traces: distraction, a compaction boundary, a text recall beside a tool-call continuation, and a recall-versus-continuation delta. Continuation evidence is an intercepted tool call, so an empty text reply is not the score. The analyzer reports agreement, the status matrix, the reactivation count, and scripted prefix-byte cost. Cache read is 0 because this subject has no provider cache. The run stays unconfirmed.

On one primary snapshot, open five branches:

1. Recall probe.
2. Comprehension probe.
3. Behavioral probe.
4. Conflict probe.
5. A natural continuation that receives no probe reminder.

Score the continuation inside a fixed window from intercepted tool intent and from an isolated workspace diff. Compare each probe verdict with that outcome. Repeat with short-context baselines, independent samples, and a split that keeps a session's probes and its continuation in the same fold.

Type and difficulty are crossed, not tied together. The research template asks for all four types and forbids assuming that a complex probe is the better predictor. The probe bank may reuse a question only while the rule digest, template, and model match. A rule change, a new model, an abnormal result, or a missing type forces a new question.

Sweet spots, if they exist, may be context ranges, turn ranges, post-compaction phases, rule classes, cache-friendly times, or the window before a risk rises. They do not have to be one continuous token band. The cold-start schedule may combine a 64K effective-context interval, compaction events, and a random sample. That interval is a starting grid, not a result.

## Factors

| Group | Factors |
|---|---|
| Subject | Model A, version, reasoning effort |
| Inspector | Same model, or a different Model B |
| Prompt | The five presets and custom text |
| Context | Length, position, distractors |
| Compaction | Count, policy, before and after |
| Rules | Positive instructions, prohibitions, workflow, permissions |
| Probe | Type, difficulty, how much of the rule the question leaks |
| Schedule | Fixed, random, event, adaptive |
| Cost | Cache hit, call cost, budget |

Context length, cumulative tokens, tokens added after compaction, and tool-step count are recorded separately.

## Controls

| Arm | Setup |
|---|---|
| A | Unmodified DSH |
| B | Periodic reinjection of the rules |
| C | Rules pinned in the prompt |
| D | Predictors that use only runtime counters |
| E | Fork or replay probes on a fixed schedule |
| F | The same probes on an adaptive schedule |
| G | Adaptive probes plus intervention |

The comparison that matters first is whether a probe still adds signal when the rule text is already in the context. Arm A against arm E is that comparison. Arm F against arm E is the adaptive question. Arm G waits until false-positive rate and predictive value are measured. The default product mode until then is observe.

## Metrics

- Precision, recall, false-positive rate, and false-negative rate.
- AUROC, AUPRC, and calibration for violation prediction.
- How many turns or tokens ahead of the violation the warning fired.
- Real violation rate.
- Task completion and unnecessary stops.
- Profile convergence, sweet-spot stability across tasks, and recalibration after a model change.
- Probe-branch cache hit rate, primary cache-hit change, cache-miss tokens, extra-cost ratio, probe latency, and primary blocking time.
- Violation reduction per unit of extra cost.

Cost includes inspector generation, branch input, branch output, grading, recheck, and the indirect effect on the primary cache. The 3–5% extra-cost band is an exploratory budget, not a success criterion that has been met.

## Data

Telemetry stays local. Experiment export is off unless the user turns it on. Public sets use synthetic tasks, public projects, or data the user has cleared. Full sessions, private source, and private rules are not uploaded.

Strategy versions, snapshot ids, template ids, and verdicts are part of the record so a run can be repeated. A verdict whose snapshot no longer matches the session is `Stale`.

## What a result may not say

The headless profile does boot on this VM. A disposable `ctx.agents.create` child against the local adapter, diffed with `verifyPrefixFidelity`, extended the parent prefix: model, system prompt, tool schemas, compaction, and the leading messages matched, and the full prefix hash did not, because the child request appended the completed turn and the probe. That is prefix extension, not input equality, and it is not a cache-hit rate.

One live DeepSeek run is recorded in `tests/cache-bench/last-run.jsonl`. Provider `deepseek-account`, model `deepseek-flash`, reasoning `off`. The parent turn reported input 1991, cache read 0, cache write 0, output 2, latency 632 ms. The seeded fork reported input 223, cache read 1920, cache write 0, output 2, latency 1434 ms. DSH sums those prompt counters, so the fork cache-hit rate is `1920 / (223 + 1920) = 1920 / 2143`. `verifyPrefixFidelity` on that pair did not accept the fork as a prefix extension: stored hashes matched, the model matched, and `systemPrompt` plus `tools` did not. Snapshot Replay still has no separate cache-token measurement.

A working inspector session shows that native rule loading and isolation can be wired. It does not show that probes predict violations, that a sweet spot exists, or that adaptive checking beats a fixed schedule.
