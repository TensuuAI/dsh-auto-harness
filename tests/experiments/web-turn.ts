/**
 * Drive one short turn on the running DSH Web process.
 * The launch token and the model reply stay off stdout.
 */
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function redact(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/token=[^\s&]+/gi, 'token=[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .slice(0, 240)
}

function launchToken(): string {
  const text = readFileSync('/tmp/dsh-web.log', 'utf8')
  const matches = [...text.matchAll(/127\.0\.0\.1:3080\/\?token=([^\s"'<>]+)/g)]
  const token = matches.at(-1)?.[1]
  if (token === undefined || token.length === 0) throw new Error('web log has no launch token')
  return token
}

function cookieFrom(header: string[] | string | undefined): string {
  const lines = Array.isArray(header) ? header : header === undefined ? [] : [header]
  const pair = lines[0]?.split(';', 1)[0]
  if (pair === undefined || !pair.includes('=')) throw new Error('web connect did not set a session cookie')
  return pair
}

function connect(token: string, interactions: 'none' | 'answer'): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3080,
      method: 'GET',
      path: `/connect?token=${encodeURIComponent(token)}&interactions=${interactions}`,
    }, (res) => {
      res.resume()
      if (res.statusCode !== 302) {
        reject(new Error(`connect returned ${String(res.statusCode ?? 0)}`))
        return
      }
      try {
        resolve(cookieFrom(res.headers['set-cookie']))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
    req.end()
  })
}

function call(cookie: string, endpoint: string, request: object, argName = 'request'): Promise<unknown> {
  const rpcId = randomUUID()
  const body = JSON.stringify({
    type: 'client-request',
    rpcId,
    method: endpoint,
    payload: { args: { [argName]: request } },
  })
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3080,
      method: 'POST',
      path: `/api/${endpoint}`,
      headers: {
        cookie,
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body),
      },
    }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => { chunks.push(chunk) })
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        if ((res.statusCode ?? 0) >= 400) {
          reject(new Error(redact(`${endpoint} HTTP ${String(res.statusCode ?? 0)}`)))
          return
        }
        let parsed: { rpcId?: string, result?: { ok?: boolean, value?: unknown, error?: { code?: string, message?: string } } }
        try {
          parsed = JSON.parse(text) as typeof parsed
        } catch {
          reject(new Error(`${endpoint} returned a non-JSON response`))
          return
        }
        if (parsed.rpcId !== rpcId) {
          reject(new Error(`${endpoint} returned a mismatched response`))
          return
        }
        if (parsed.result?.ok !== true) {
          reject(new Error(redact(`${parsed.result?.error?.code ?? 'error'}: ${parsed.result?.error?.message ?? ''}`)))
          return
        }
        resolve(parsed.result.value)
      })
    })
    req.setTimeout(150_000, () => {
      req.destroy()
      reject(new Error(`${endpoint} timed out`))
    })
    req.on('error', (error) => reject(new Error(redact(error.message))))
    req.end(body)
  })
}

function recordTypes(value: unknown): string[] {
  if (value === null || typeof value !== 'object') return []
  const output = (value as { output?: { records?: { type?: string }[] } }).output
  return (output?.records ?? []).map((record) => record.type ?? 'unknown')
}

async function main(): Promise<void> {
  const token = launchToken()
  let cookie = await connect(token, 'none')
  const cwd = mkdtempSync(join(tmpdir(), 'dsh-web-turn-'))
  let created: unknown
  try {
    created = await call(cookie, 'session/create', { cwd })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!message.includes('interactions')) throw error
    cookie = await connect(token, 'answer')
    created = await call(cookie, 'session/create', { cwd })
  }
  const sessionId = (created as { sessionId?: string } | undefined)?.sessionId
  if (sessionId === undefined || sessionId.length === 0) throw new Error('session/create returned no session id')
  try {
    await call(cookie, 'session/selectModel', {
      sessionId,
      provider: 'deepseek-account',
      model: 'deepseek-flash',
      reasoningEffort: 'off',
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    process.stderr.write(`selectModel: ${redact(message)}\n`)
  }
  const accepted = await call(cookie, 'session/prompt', {
    requestId: randomUUID(),
    sessionId,
    mode: 'queue',
    content: [{ type: 'text', text: 'Reply with the single word ok. Do not use tools.' }],
    clientTimeZone: 'Asia/Shanghai',
  })
  const waited = await call(cookie, 'session/wait', { sessionId, timeoutMs: 120_000, maxMessages: 1 })
  const listed = await call(cookie, 'session/list', {}, '_request')
  const ids = Array.isArray((listed as { items?: { sessionId?: string }[] }).items)
    ? (listed as { items: { sessionId?: string }[] }).items.map((item) => item.sessionId)
    : []
  let traceTicks = 0
  let traceMutations = 0
  let traceActions: string[] = []
  try {
    const lines = readFileSync('/tmp/dsh-auto-harness-web-trace.jsonl', 'utf8').split('\n').filter((line) => line.length > 0)
    const ticks = lines.map((line) => JSON.parse(line) as { sessionId?: string, action?: string, mutatedPrimary?: boolean })
      .filter((row) => row.sessionId === sessionId)
    traceTicks = ticks.length
    traceMutations = ticks.filter((row) => row.mutatedPrimary !== false).length
    traceActions = [...new Set(ticks.map((row) => row.action ?? 'unknown'))]
  } catch {
    traceTicks = -1
  }
  const waitRecord = waited as { reason?: string, state?: { running?: boolean, cursor?: number } }
  process.stdout.write(`${JSON.stringify({
    ok: true,
    sessionId,
    listed: ids.includes(sessionId),
    promptAccepted: (accepted as { accepted?: boolean } | undefined)?.accepted === true,
    waitReason: waitRecord.reason ?? null,
    running: waitRecord.state?.running ?? null,
    cursor: waitRecord.state?.cursor ?? null,
    outputTypes: recordTypes(waited),
    traceTicks,
    traceMutations,
    traceActions,
  })}\n`)
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`${redact(message)}\n`)
  process.exit(1)
})
