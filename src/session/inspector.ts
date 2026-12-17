import { inspectorCreateMeta, type HiddenSessionMeta } from './origin.ts'

export interface InspectorSessionInput {
  sessionId: string
  cwd?: string
  parentSessionId: string
  provider: string
  model: string
  maxTokens: number
  reasoningEffort?: string
}

/** Create options for one isolated inspector. No seed, so it does not inherit parent history. */
export function inspectorCreateOptions(input: InspectorSessionInput): {
  sessionId: string
  meta: HiddenSessionMeta
  agentOptions: { provider: string, model: string, maxTokens: number, reasoningEffort?: string }
} {
  return {
    sessionId: input.sessionId,
    meta: inspectorCreateMeta({
      parentSessionId: input.parentSessionId,
      ...input.cwd === undefined ? {} : { cwd: input.cwd },
    }),
    agentOptions: {
      provider: input.provider,
      model: input.model,
      maxTokens: input.maxTokens,
      ...input.reasoningEffort === undefined || input.reasoningEffort.length === 0
        ? {}
        : { reasoningEffort: input.reasoningEffort },
    },
  }
}

/**
 * One inspector serves question generation and report writing.
 * Results are read from the child transcript by the plugin; they are not
 * delivered into the parent session.
 */
export interface InspectorSession {
  readonly sessionId: string
  ask(prompt: string): Promise<{ text: string }>
  dispose(): Promise<void>
}
