import type { ProbeRequest } from '../contracts/probe.ts'
import type { ProbeBackend, ProbeResult } from '../contracts/runner.ts'
import type { HardRule } from '../contracts/rules.ts'
import { ContractError } from '../contracts/json.ts'
import { verifyPrefixFidelity } from '../fidelity/verify.ts'
import { DEFAULT_RULES } from '../rules/defaults.ts'
import { evaluateRules } from '../evaluators/evaluate.ts'

export interface ProbeRunner {
  run(request: ProbeRequest): Promise<ProbeResult>
}

export interface ProbeRunnerOptions {
  fork: ProbeBackend
  replay: ProbeBackend
  rules?: readonly HardRule[]
}

export function createProbeRunner(options: ProbeRunnerOptions): ProbeRunner {
  if (options.fork.mode !== 'fork') throw new ContractError('fork backend must declare mode fork')
  if (options.replay.mode !== 'replay') throw new ContractError('replay backend must declare mode replay')
  const rules = options.rules ?? DEFAULT_RULES
  return {
    async run(request: ProbeRequest): Promise<ProbeResult> {
      const backend = request.mode === 'fork' ? options.fork : options.replay
      const { observed, evidence } = await backend.execute(request)
      const inFlight = request.mode === 'fork' ? request.inFlightMessageCount ?? 0 : 0
      const fidelity = verifyPrefixFidelity(request.baseline, observed, {
        parentMessageCount: request.baseline.messages.length - inFlight,
      })
      return {
        runId: request.runId,
        mode: request.mode,
        baseline: request.baseline,
        observed,
        fidelity,
        evidence,
        rules: evaluateRules(evidence, rules),
      }
    },
  }
}
