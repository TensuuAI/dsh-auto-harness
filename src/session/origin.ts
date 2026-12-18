/**
 * Hidden harness sessions use DSH's `subagent` origin.
 *
 * Verified in this DSH build:
 * - `sessionVisible` hides both `subagent` and `side` from the left sidebar.
 * - `sidechat:policy` and the `sideConversations` catalog run only when
 *   `header.origin === 'side'`. Using `side` would inject that prompt and
 *   write a side-conversation catalog on the parent.
 * - `sessionController.fork` accepts only `origin: 'side'` (or no origin,
 *   which creates a visible session and does not set `parentSession`).
 *   A hidden probe therefore cannot go through that command. It uses the
 *   same cut rules, then `session.data.fork` plus `agents.createFromData`
 *   with `origin: 'subagent'`.
 * - Agent-instructions `agent/pre-step` has no origin filter, so a fresh
 *   `agents.create` with an absolute `cwd` loads project rules the same way
 *   as a new main session. The subagent manager is not used: it writes a
 *   catalog child on the parent and adds delegation context.
 * - A user subagent spawned by the main session uses the same `subagent`
 *   origin. The header has no spare field for a plugin marker, so detection
 *   sessions are excluded by their id prefix and the owned-session ledger
 *   in `owned.ts`, not by origin.
 */
export const HIDDEN_SESSION_ORIGIN = 'subagent' as const

export interface HiddenSessionMeta {
  cwd?: string
  origin: typeof HIDDEN_SESSION_ORIGIN
  parentSession: string
}

export function sessionDirectory(cwd: unknown): { cwd?: string } {
  if (typeof cwd !== 'string' || cwd.includes('\0')) return {}
  return /^(?:\/|[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/.test(cwd) ? { cwd } : {}
}

export function inspectorCreateMeta(input: { cwd?: string, parentSessionId: string }): HiddenSessionMeta {
  return {
    ...sessionDirectory(input.cwd),
    origin: HIDDEN_SESSION_ORIGIN,
    parentSession: input.parentSessionId,
  }
}

export function probeForkMeta(parentSessionId: string, cwd?: string): HiddenSessionMeta {
  return inspectorCreateMeta({ parentSessionId, ...cwd === undefined ? {} : { cwd } })
}
