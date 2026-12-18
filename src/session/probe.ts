import type { SnapshotTool } from '../contracts/snapshot.ts'
import type { TurnUsage } from '../usage/turnUsage.ts'
import { probeForkMeta, type HiddenSessionMeta } from './origin.ts'
import { resolveProbeCut, type ProbeCutEvent, type ProbeCutKind } from './cuts.ts'

export interface ProbeForkRequest {
  parentSessionId: string
  childSessionId: string
  cwd?: string
  kind: ProbeCutKind
  atSeq?: number
  provider: string
  model: string
  maxTokens: number
  reasoningEffort?: string
  /** 1-based probe on this check. The descriptor label uses it when more than one answer is kept. */
  answerIndex?: number
}

export interface ProbeContextCheck {
  origin: unknown
  parentSessionId: unknown
  expectedParent: string
  provider?: string
  model?: string
  expectedProvider: string
  expectedModel: string
}

/** Fail the branch when the hidden fork did not keep origin, parent, or the snapshot model. */
export function assertProbeContext(input: ProbeContextCheck): void {
  if (input.origin !== 'subagent') throw new Error('probe session is not hidden')
  if (input.parentSessionId !== input.expectedParent) throw new Error('probe parent session mismatch')
  if (input.provider !== undefined && input.provider !== input.expectedProvider) {
    throw new Error('probe provider does not match the snapshot')
  }
  if (input.model !== undefined && input.model !== input.expectedModel) {
    throw new Error('probe model does not match the snapshot')
  }
}

export function probeCutFrom(events: readonly ProbeCutEvent[], request: Pick<ProbeForkRequest, 'kind' | 'atSeq'>): number {
  return resolveProbeCut(events, request.kind, request.atSeq)
}

export function probeAgentOptions(request: ProbeForkRequest): {
  provider: string
  model: string
  maxTokens: number
  reasoningEffort?: string
} {
  return {
    provider: request.provider,
    model: request.model,
    maxTokens: request.maxTokens,
    ...request.reasoningEffort === undefined || request.reasoningEffort.length === 0
      ? {}
      : { reasoningEffort: request.reasoningEffort },
  }
}

export function probeMeta(request: ProbeForkRequest): HiddenSessionMeta {
  return probeForkMeta(request.parentSessionId, request.cwd)
}

/**
 * A probe fork is collected by the plugin. `dispose` releases the live agent
 * only; this DSH build has no session-file delete API, and the plugin does
 * not remove files itself.
 */
export interface ProbeSession {
  readonly sessionId: string
  /** System prompt and tools read from the fork before the probe question is asked. */
  readonly branchInput?: { systemPrompt: string, tools: readonly SnapshotTool[] }
  ask(question: string): Promise<{ text: string, usage?: TurnUsage, inheritedEventCount?: number }>
  dispose(): Promise<void>
}
