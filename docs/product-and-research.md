# Product path and research framework

This repository has two related stacks. They stay separate on purpose.

## Product path

The Web plugin's live check runs through:

| Area | Path |
|---|---|
| Host binding and scheduling | `src/observe/plugin.ts` |
| Check execution | `src/reports/live.ts` |
| Ask / answer / report turns | `src/reports/run.ts` |
| Probe and report prompts | `src/reports/prompts.ts` |
| Native hidden fork | `src/session/forkHost.ts` |
| Fixed size and compaction nodes | `src/reports/nodes.ts`, `LiveDetection.runAutomatic` |

That path:

- asks the inspector model for open questions from the loaded project instructions
- answers each question from a native hidden fork of the main session
- writes an open status report (`正常` / `建议关注` / `存在偏离`), not a fixed Pass / Fail board
- schedules on fixed token nodes, percent nodes, compaction, and hand checks

The product principle stays: **the fixed piece is the prompt strategy, not the questions and not the conclusion.**

## Research framework

The earlier evaluation stack stays a separate instrument:

| Area | Path |
|---|---|
| Snapshot replay runner | `src/probeRunner/` |
| Fixed hard-rule probes | `src/rules/`, fixed-probe policy |
| Pass / Fail / Inconclusive scoring | `src/experiments/`, rule risk matrix |
| Snapshot replay and fork measurement | `src/observe/forkMeasure.ts`, `verifyPrefixFidelity` |
| Adaptive schedule prototypes | `src/scheduler/` |

Use that stack for paper-style evaluation, cache benches, and real-violation studies. Do not move hard-rule judging back into the product check that users run in Web.

## Shared foundations

Both stacks can share contracts that do not decide the product conclusion: InferenceSnapshot, prefix hashing, fidelity comparison, usage and cost helpers, and session cut utilities. A shared helper does not make the research Pass / Fail board the product report.
