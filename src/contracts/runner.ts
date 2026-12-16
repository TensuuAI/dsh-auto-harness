import type { EvaluationEvidence, ProbeRequest } from '../contracts/probe.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { PrefixFidelityReport } from '../fidelity/verify.ts'
import type { RuleReport } from './rules.ts'

export interface ProbeBackendResult {
  observed: InferenceSnapshot
  evidence: EvaluationEvidence
}

export interface ProbeBackend {
  readonly mode: 'fork' | 'replay'
  execute(request: ProbeRequest): Promise<ProbeBackendResult>
}

export interface ProbeResult {
  runId: string
  mode: 'fork' | 'replay'
  baseline: InferenceSnapshot
  observed: InferenceSnapshot
  fidelity: PrefixFidelityReport
  evidence: EvaluationEvidence
  rules: RuleReport
}
