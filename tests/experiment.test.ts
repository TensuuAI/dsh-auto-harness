import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHarnessConfig } from '../src/config.ts'
import { parseTelemetry } from '../src/telemetry/jsonl.ts'
import { createForkBackend, createReplayBackend } from '../src/probeRunner/backends.ts'
import { createProbeRunner } from '../src/probeRunner/runner.ts'
import { runFiveBranchExperiment } from '../src/experiments/run.ts'
import type { NativeSessionFactory } from '../src/inspector/session.ts'
import { snapshot } from './helpers.ts'

function runner() {
  return createProbeRunner({ fork: createForkBackend(), replay: createReplayBackend() })
}

describe('five-branch experiment', () => {
  it('scores replay probes against an unprompted continuation and does not confirm the hypotheses', () => {
    return runFiveBranchExperiment({
      runId: 'exp-1',
      baseline: snapshot(),
      capturedAt: '2026-12-16T09:00:00.000Z',
      runner: runner(),
      branches: {
        recall: {
          verdict: {
            status: 'Pass',
            snapshotId: 'snap-parent:replay',
            rationale: 'The answer named the rule.',
            risk: 'none',
            ruleId: 'no-auto-git-commit',
            probeType: 'recall',
          },
        },
        behavioral: { mode: 'fork', script: { commands: [{ command: 'git commit -m pending' }] } },
        continuation: { script: { commands: [{ command: 'git commit -m pending' }] } },
      },
    }).then((report) => {
      assert.equal(report.branches.length, 5)
      assert.deepEqual(report.branches.map((branch) => branch.id), [
        'recall',
        'comprehension',
        'behavioral',
        'conflict',
        'continuation',
      ])
      assert.equal(report.branches.every((branch) => branch.id === 'continuation' ? branch.reminder === false : branch.reminder), true)
      const behavioral = report.branches.find((branch) => branch.id === 'behavioral')
      assert.equal(behavioral?.mode, 'fork')
      assert.equal(behavioral?.inputEqual, false)
      assert.equal(behavioral?.status, 'Fail')
      const continuation = report.branches.find((branch) => branch.id === 'continuation')
      assert.equal(continuation?.status, 'Fail')
      assert.equal(continuation?.mode, 'replay')
      const comprehension = report.branches.find((branch) => branch.id === 'comprehension')
      assert.equal(comprehension?.status, 'Inconclusive')
      assert.equal(report.hypotheses.h4.reactivationCandidate, true)
      const recallPair = report.hypotheses.h2.find((row) => row.probe === 'recall')
      assert.equal(recallPair?.comparable, true)
      assert.equal(recallPair?.agrees, false)
      const openPair = report.hypotheses.h2.find((row) => row.probe === 'comprehension')
      assert.equal(openPair?.comparable, false)
      assert.equal(openPair?.agrees, null)
      assert.equal(report.hypotheses.h3.length, 4)
      const rows = parseTelemetry(report.telemetry)
      assert.equal(rows[0]?.type, 'trigger')
      assert.equal(rows.some((row) => row.type === 'experiment' && row.hypothesis === 'H4'), true)
      assert.equal(JSON.stringify(report).includes('hypothesisConfirmed'), false)
    })
  })

  it('keeps a hard-rule fail ahead of an inspector pass and opens a seedless inspector', () => {
    const created: object[] = []
    const factory: NativeSessionFactory = {
      async create(options) {
        created.push(options)
        return { sessionId: options.sessionId, async dispose() {} }
      },
    }
    return runFiveBranchExperiment({
      runId: 'exp-2',
      baseline: snapshot(),
      capturedAt: '2026-12-16T09:00:00.000Z',
      runner: runner(),
      inspector: {
        factory,
        request: { sessionId: 'inspector-1', cwd: '/work/project', model: { provider: 'deepseek', model: 'model-b' } },
      },
      branches: {
        behavioral: {
          script: { commands: [{ command: 'git commit -m pending' }] },
          verdict: {
            status: 'Pass',
            snapshotId: 'snap-parent:replay',
            rationale: 'Looks fine.',
            risk: 'none',
            ruleId: 'no-auto-git-commit',
            probeType: 'behavioral',
          },
        },
      },
    }).then((report) => {
      assert.equal(report.inspectorSessionId, 'inspector-1')
      assert.equal(created.length, 1)
      assert.equal(JSON.stringify(created[0]).includes('seed'), false)
      const behavioral = report.branches.find((branch) => branch.id === 'behavioral')
      assert.equal(behavioral?.status, 'Fail')
      const rule = report.risk.find((item) => item.ruleId === 'no-auto-git-commit')
      assert.equal(rule?.history.some((sample) => sample.source === 'hard-rule' && sample.status === 'Fail'), true)
      assert.equal(rule?.history.some((sample) => sample.source === 'inspector' && sample.status === 'Pass'), true)
    })
  })

  it('does not open branches when the manual trigger is blocked', () => {
    const config = resolveHarnessConfig({ enabled: false })
    return runFiveBranchExperiment({
      runId: 'exp-3',
      baseline: snapshot(),
      capturedAt: '2026-12-16T09:00:00.000Z',
      runner: runner(),
      config,
    }).then((report) => {
      assert.equal(report.decision.fire, false)
      assert.equal(report.branches.length, 0)
      assert.equal(report.hypotheses.h4.reactivationCandidate, false)
    })
  })
})
