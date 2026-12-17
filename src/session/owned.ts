import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export const INSPECTOR_ID_PREFIX = 'harness-inspector-'
export const PROBE_ID_PREFIX = 'harness-probe-'

const LEDGER_VERSION = 1
const LEDGER_LIMIT = 1024

/**
 * DSH writes a session header from a fixed field list (`id`, `origin`,
 * `parentSession`, `delegationDepth`, and a few others). `buildSessionHeader`
 * drops every other field, so this plugin cannot store its own flag on the
 * session. User subagents and these detection sessions both use
 * `origin: 'subagent'`.
 *
 * The durable markers are the session id prefix, which DSH persists as
 * `header.id`, and this ledger file. The in-memory set covers the same ids
 * before the next process start. A detection session is excluded when either
 * marker matches, including after a restart.
 */
export function isHarnessSessionId(sessionId: string | undefined): boolean {
  if (sessionId === undefined || sessionId.length === 0) return false
  return sessionId.startsWith(INSPECTOR_ID_PREFIX) || sessionId.startsWith(PROBE_ID_PREFIX)
}

/**
 * A child the main session spawned through DSH, rather than a detection
 * session this plugin opened. Those children also use `origin: 'subagent'`.
 * A child whose parent is already a detection session is not included.
 */
export function isUserSubagentSession(input: {
  id?: string
  origin?: string
  parentSession?: string
}): boolean {
  if (input.origin !== 'subagent') return false
  if (typeof input.parentSession !== 'string' || input.parentSession.length === 0) return false
  if (isHarnessSessionId(input.id) || isHarnessSessionId(input.parentSession)) return false
  return true
}

/** Session ids this plugin has opened. Mode 600. The id prefix is also enough. */
export class OwnedSessionLedger {
  private ids: string[] = []

  constructor(private readonly path: string | undefined) {
    if (path !== undefined) this.load(path)
  }

  has(sessionId: string | undefined): boolean {
    return sessionId !== undefined && this.ids.includes(sessionId)
  }

  claim(sessionId: string): void {
    if (sessionId.length === 0 || this.ids.includes(sessionId)) return
    this.ids.push(sessionId)
    if (this.ids.length > LEDGER_LIMIT) this.ids.splice(0, this.ids.length - LEDGER_LIMIT)
    this.save()
  }

  list(): readonly string[] {
    return [...this.ids]
  }

  private load(path: string): void {
    try {
      const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
      if (typeof parsed !== 'object' || parsed === null) return
      const body = parsed as { v?: unknown, ids?: unknown }
      if (body.v !== LEDGER_VERSION || !Array.isArray(body.ids)) return
      this.ids = body.ids.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(-LEDGER_LIMIT)
    } catch {
      this.ids = []
    }
  }

  private save(): void {
    if (this.path === undefined) return
    try {
      const directory = dirname(this.path)
      mkdirSync(directory, { recursive: true })
      const temporary = `${this.path}.${String(process.pid)}.tmp`
      writeFileSync(temporary, `${JSON.stringify({ v: LEDGER_VERSION, ids: this.ids })}\n`, { mode: 0o600 })
      renameSync(temporary, this.path)
      chmodSync(this.path, 0o600)
    } catch {
      // A missed write must not stop the session. The id prefix still excludes it.
    }
  }
}
