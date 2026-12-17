const SESSION_ID = /^[\w.-]{1,200}$/

export interface CheckTarget {
  sessionId?: string
}

/**
 * Read an optional session id from a check body.
 * An empty body checks the last snapshot, which is what the settings page sends.
 * A present session id must be a short token. Anything else is rejected.
 */
export function checkSessionId(body: unknown): { ok: true, target: CheckTarget } | { ok: false } {
  if (body === undefined) return { ok: true, target: {} }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false }
  if (!Object.hasOwn(body, 'sessionId')) return { ok: true, target: {} }
  const value = (body as { sessionId?: unknown }).sessionId
  if (typeof value !== 'string' || !SESSION_ID.test(value)) return { ok: false }
  return { ok: true, target: { sessionId: value } }
}
