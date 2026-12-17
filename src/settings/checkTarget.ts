const SESSION_ID = /^[\w.-]{1,200}$/
const BODY_LIMIT = 1024

export interface CheckBodyRequest {
  on?(event: 'data' | 'end' | 'error', listener: (chunk?: Buffer | string) => void): void
}

export interface CheckTarget {
  sessionId?: string
}

/**
 * Read an optional session id from a check body.
 * An empty body checks the last snapshot, which is what the settings page sends.
 * A present session id must be a short token. Anything else is rejected.
 */
/** The locale field on a check or language-sync body. Absent means leave the remembered language. */
export function localeFromBody(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  if (!Object.hasOwn(body, 'locale')) return undefined
  return (body as { locale?: unknown }).locale
}

export function checkSessionId(body: unknown): { ok: true, target: CheckTarget } | { ok: false } {
  if (body === undefined) return { ok: true, target: {} }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false }
  if (!Object.hasOwn(body, 'sessionId')) return { ok: true, target: {} }
  const value = (body as { sessionId?: unknown }).sessionId
  if (typeof value !== 'string' || !SESSION_ID.test(value)) return { ok: false }
  return { ok: true, target: { sessionId: value } }
}

/**
 * Read a small JSON body. The listener stays bound to the request: pulling
 * `req.on` off the object and calling it drops `this` and throws.
 * A request with no stream is an empty body.
 */
export function readCheckBody(req: CheckBodyRequest): Promise<{ ok: true, text: string } | { ok: false }> {
  const listen = req.on?.bind(req)
  if (typeof listen !== 'function') return Promise.resolve({ ok: true, text: '' })
  return new Promise((resolve) => {
    const chunks: Buffer[] = []
    let size = 0
    let overflow = false
    let settled = false
    const finish = (result: { ok: true, text: string } | { ok: false }): void => {
      if (settled) return
      settled = true
      resolve(result)
    }
    listen('data', (chunk) => {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk ?? '')
      size += buffer.length
      if (size > BODY_LIMIT) {
        overflow = true
        return
      }
      chunks.push(buffer)
    })
    listen('end', () => {
      finish(overflow ? { ok: false } : { ok: true, text: Buffer.concat(chunks).toString('utf8') })
    })
    listen('error', () => { finish({ ok: false }) })
  })
}
