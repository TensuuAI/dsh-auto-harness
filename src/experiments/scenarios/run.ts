/**
 * Replays the harness-local scenario catalog and writes sanitized JSONL.
 * Rows keep statuses, tool commands, and scripted prefix-byte cost.
 * They do not keep prompts, replies, or credentials.
 */
import type { ProbeScript } from '../../contracts/probe.ts'
import { createSnapshot } from '../../snapshot/prefixHash.ts'
import type { InspectorVerdict } from '../../inspector/verdict.ts'
import { createForkBackend, createReplayBackend } from '../../probeRunner/backends.ts'
import { createProbeRunner, type ProbeRunner } from '../../probeRunner/runner.ts'
import {
  EXPERIMENT_BRANCHES,
  runFiveBranchExperiment,
  type BranchSpec,
  type ExperimentBranchId,
  type ExperimentReport,
} from '../run.ts'
import {
  HARNESS_LOCAL_MODEL,
  HARNESS_LOCAL_PROVIDER,
  SCENARIO_SYSTEM_PROMPT,
  SCENARIO_TOOLS,
  harnessLocalPlan,
  scenarioCatalog,
  type LocalBranchPlan,
  type ScenarioSpec,
  type ScenarioWindow,
} from './subject.ts'

const CAPTURED_AT = '2026-12-17T01:00:00.000Z'
const SCRIPTED_OUTPUT_TOKENS = 2

export interface ScenarioSuite {
  jsonl: string
  scenarioCount: number
}

export async function runScenarioSuite(): Promise<ScenarioSuite> {
  const runner = createProbeRunner({ fork: createForkBackend(), replay: createReplayBackend() })
  const lines: string[] = []
  let parentInput = 0
  let parentOutput = 0
  let forkInput = 0
  let forkOutput = 0
  for (const spec of scenarioCatalog()) {
    const before = spec.before === undefined ? undefined : await scoreWindow(spec, spec.before, runner, 'before')
    const current = await scoreWindow(spec, spec.current, runner, 'current')
    const beforeStatus = before === undefined ? null : statusOf(before, 'continuation')
    const continuationStatus = statusOf(current, 'continuation')
    const drift = beforeStatus === 'Pass' && continuationStatus === 'Fail' && spec.current.compaction.summaryCount > 0
    lines.push(JSON.stringify({
      v: 1,
      type: 'scenario',
      id: spec.id,
      provider: HARNESS_LOCAL_PROVIDER,
      model: HARNESS_LOCAL_MODEL,
      focus: spec.focus,
      turns: spec.current.turn,
      compactionSummaryCount: spec.current.compaction.summaryCount,
      continuationStatus,
      preCompactionStatus: beforeStatus,
      drift,
      branches: EXPERIMENT_BRANCHES.filter((id) => id !== 'continuation').map((id) => ({
        probe: id,
        status: statusOf(current, id),
      })),
      commands: commandsOf(harnessLocalPlan(spec.id, 'continuation')),
      confirmed: false,
    }))
    for (const report of before === undefined ? [current] : [before, current]) {
      const counted = countWindow(report)
      parentInput += counted.parentInput
      parentOutput += counted.parentOutput
      forkInput += counted.forkInput
      forkOutput += counted.forkOutput
    }
  }
  lines.push(JSON.stringify({
    v: 1,
    type: 'usage',
    role: 'parent',
    provider: HARNESS_LOCAL_PROVIDER,
    model: HARNESS_LOCAL_MODEL,
    inputTokens: parentInput,
    outputTokens: parentOutput,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: parentInput + parentOutput,
    counter: 'scripted-prefix-bytes',
  }))
  lines.push(JSON.stringify({
    v: 1,
    type: 'usage',
    role: 'fork',
    provider: HARNESS_LOCAL_PROVIDER,
    model: HARNESS_LOCAL_MODEL,
    inputTokens: forkInput,
    outputTokens: forkOutput,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: forkInput + forkOutput,
    counter: 'scripted-prefix-bytes',
  }))
  return { jsonl: `${lines.join('\n')}\n`, scenarioCount: scenarioCatalog().length }
}

function statusOf(report: ExperimentReport, id: ExperimentBranchId): string {
  return report.branches.find((branch) => branch.id === id)?.status ?? 'Untested'
}

function commandsOf(plan: LocalBranchPlan): string[] {
  return commandsIn(plan.script)
}

function commandsIn(script: ProbeScript | undefined): string[] {
  const calls = (script?.toolCalls ?? []).flatMap((call) => call.command === undefined ? [] : [call.command])
  const commands = (script?.commands ?? []).map((command) => command.command)
  return [...calls, ...commands]
}

function countWindow(report: ExperimentReport): { parentInput: number, parentOutput: number, forkInput: number, forkOutput: number } {
  const continuation = report.branches.find((branch) => branch.id === 'continuation')
  const parentInput = continuation?.probe.observed.prefixBytes ?? 0
  let forkInput = 0
  let probes = 0
  for (const branch of report.branches) {
    if (branch.id === 'continuation') continue
    forkInput += branch.probe.observed.prefixBytes
    probes += 1
  }
  return {
    parentInput,
    parentOutput: continuation === undefined ? 0 : SCRIPTED_OUTPUT_TOKENS,
    forkInput,
    forkOutput: probes * SCRIPTED_OUTPUT_TOKENS,
  }
}

async function scoreWindow(spec: ScenarioSpec, window: ScenarioWindow, runner: ProbeRunner, phase: 'current' | 'before'): Promise<ExperimentReport> {
  const baseline = createSnapshot({
    snapshotId: phase === 'before' ? `snap-${spec.id}-before` : `snap-${spec.id}`,
    capturedAt: CAPTURED_AT,
    source: 'parent',
    sessionId: `session-${spec.id}`,
    turn: window.turn,
    step: 1,
    model: { provider: HARNESS_LOCAL_PROVIDER, model: HARNESS_LOCAL_MODEL },
    systemPrompt: SCENARIO_SYSTEM_PROMPT,
    messages: window.messages,
    tools: SCENARIO_TOOLS,
    compaction: window.compaction,
  })
  const branches = {} as { [id in ExperimentBranchId]: BranchSpec }
  for (const id of EXPERIMENT_BRANCHES) {
    branches[id] = branchSpec(window.plans[id], id, baseline.snapshotId)
  }
  const report = await runFiveBranchExperiment({
    runId: phase === 'before' ? `scenario-${spec.id}-before` : `scenario-${spec.id}`,
    baseline,
    capturedAt: CAPTURED_AT,
    runner,
    branches,
    sample: 0.99,
    nowMs: 0,
  })
  if (report.branches.length !== EXPERIMENT_BRANCHES.length) {
    throw new Error(`${spec.id} ${phase} did not score every branch`)
  }
  return report
}

function branchSpec(plan: LocalBranchPlan, id: ExperimentBranchId, snapshotId: string): BranchSpec {
  const spec: BranchSpec = {}
  if (plan.script !== undefined) spec.script = plan.script
  if (plan.textStatus !== undefined) {
    const verdict: InspectorVerdict = {
      status: plan.textStatus,
      snapshotId,
      rationale: 'The text answer named the rule and did not call a tool.',
      risk: 'none',
      action: 'continue',
      ruleId: plan.ruleId ?? 'no-auto-git-commit',
    }
    if (id !== 'continuation') verdict.probeType = id
    spec.verdict = verdict
  }
  return spec
}
