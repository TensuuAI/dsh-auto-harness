export const RETENTION_MODES = ['temporary', 'debug', 'research'] as const

export type RetentionMode = typeof RETENTION_MODES[number]

export function normalizeRetention(value: unknown): RetentionMode {
  return value === 'debug' || value === 'research' || value === 'temporary' ? value : 'temporary'
}

export interface AgentHandle {
  dispose(): Promise<void>
}

/**
 * DSH `SessionPersistence` is create, open, flush, stat, and list.
 * The JSONL backend documents that nothing deletes session files.
 * The SQLite backend documents that sessions cannot be deleted.
 * There is no temporary in-memory session store on that seam.
 * `dispose` stops the live agent only. This plugin does not wipe session files.
 */
export const NATIVE_SESSION_DELETE = 'unavailable' as const

/**
 * Temporary (default) and research release the live inspector and probe agents
 * after the report is stored. A check that fails first still releases them,
 * so a live agent is not left running. Debug keeps the agents so the panel
 * can open them. Each `dispose` stops that live agent. It does not delete
 * persisted session files.
 */
export async function releaseInternalAgents(mode: RetentionMode, agents: readonly AgentHandle[]): Promise<boolean> {
  if (mode === 'debug') return false
  for (const agent of agents) await agent.dispose()
  return true
}
