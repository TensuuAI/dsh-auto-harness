export const RETENTION_MODES = ['temporary', 'debug', 'research'] as const

export type RetentionMode = typeof RETENTION_MODES[number]

export function normalizeRetention(value: unknown): RetentionMode {
  return value === 'debug' || value === 'research' || value === 'temporary' ? value : 'temporary'
}

export interface AgentHandle {
  dispose(): Promise<void>
}

/**
 * Temporary (default) and research release the live inspector and probe agents
 * after the report, Q&A, and cost are stored. Debug keeps the agents so the
 * panel can open them. `dispose` closes the live agent and releases the write
 * lock; it does not delete persisted session files, and no native delete API
 * exists on session persistence.
 */
export async function releaseInternalAgents(mode: RetentionMode, agents: readonly AgentHandle[]): Promise<boolean> {
  if (mode === 'debug') return false
  for (const agent of agents) await agent.dispose()
  return true
}
