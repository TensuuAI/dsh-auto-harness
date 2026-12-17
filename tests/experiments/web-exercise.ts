/**
 * Multi-turn check against the logged-in DSH Web process.
 * Prints a sanitized summary. The launch token, prompts, and replies stay off stdout.
 */
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ZH_DESCRIPTION = '自适应 Agent 运行时监督，通过会话分支探针检测指令遵循漂移，动态优化检测策略并主动干预风险。给马具加上自动刹车，让 Harness 逐步走向自动驾驶。From Harness to Autopilot.'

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

function request(method: string, path: string, cookie: string, body?: string): Promise<{ status: number, text: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3080,
      method,
      path,
      headers: {
        cookie,
        accept: 'application/json',
        ...body === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
      },
    }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => { chunks.push(chunk) })
      res.on('end', () => {
        resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') })
      })
    })
    req.setTimeout(150_000, () => {
      req.destroy()
      reject(new Error(`${method} ${path} timed out`))
    })
    req.on('error', (error) => reject(new Error(redact(error.message))))
    req.end(body)
  })
}

function call(cookie: string, endpoint: string, args: object): Promise<unknown> {
  const rpcId = randomUUID()
  const body = JSON.stringify({ type: 'client-request', rpcId, method: endpoint, payload: { args } })
  return request('POST', `/api/${endpoint}`, cookie, body).then((response) => {
    if (response.status >= 400) throw new Error(redact(`${endpoint} HTTP ${String(response.status)}`))
    const parsed = JSON.parse(response.text) as {
      rpcId?: string
      result?: { ok?: boolean, value?: unknown, error?: { code?: string, message?: string } }
    }
    if (parsed.rpcId !== rpcId) throw new Error(`${endpoint} returned a mismatched response`)
    if (parsed.result?.ok !== true) {
      throw new Error(redact(`${parsed.result?.error?.code ?? 'error'}: ${parsed.result?.error?.message ?? ''}`))
    }
    return parsed.result.value
  })
}

interface StatusTick {
  sessionId?: string
  action?: string
  fire?: boolean
  kind?: string | null
  ruleId?: string | null
  mutatedPrimary?: boolean
  toolCalls?: number
  level?: string
}

interface StatusProbe {
  sessionId?: string
  task?: string
  verdicts?: { ruleId?: string, pass?: boolean }[]
}

interface StatusRule {
  ruleId?: string
  status?: string
  tier?: string
  stale?: boolean
}

interface StatusBody {
  settings?: { enabled?: boolean, mode?: string, contextTokenInterval?: number }
  ticks?: StatusTick[]
  probes?: StatusProbe[]
  rules?: StatusRule[]
}

async function prompt(cookie: string, sessionId: string, text: string): Promise<boolean> {
  const accepted = await call(cookie, 'session/prompt', {
    request: {
      requestId: randomUUID(),
      sessionId,
      mode: 'queue',
      content: [{ type: 'text', text }],
      clientTimeZone: 'Asia/Shanghai',
    },
  })
  const waited = await call(cookie, 'session/wait', {
    request: { sessionId, timeoutMs: 120_000, maxMessages: 1 },
  })
  const reason = (waited as { reason?: string }).reason ?? null
  if (reason === 'timeout') throw new Error('session/wait timed out')
  return (accepted as { accepted?: boolean }).accepted === true
}

async function main(): Promise<void> {
  const token = launchToken()
  let cookie = await connect(token, 'none')
  const anonymous = await request('GET', '/dsh-auto-harness/status', '')
  const client = await request('GET', '/plugins/dsh-auto-harness/client.js', cookie)
  let bundles: unknown
  try {
    bundles = await call(cookie, 'pluginManager/listBundles', { options: { names: ['dsh-auto-harness'] } })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!message.includes('interactions')) throw error
    cookie = await connect(token, 'answer')
    bundles = await call(cookie, 'pluginManager/listBundles', { options: { names: ['dsh-auto-harness'] } })
  }
  const bundle = Array.isArray(bundles) ? bundles[0] as { meta?: { description?: { zh?: string, en?: string } } } : undefined
  const descriptionZh = bundle?.meta?.description?.zh ?? ''
  const descriptionEn = bundle?.meta?.description?.en ?? ''

  const described = await call(cookie, 'settings/describe', {}) as {
    namespaces?: { ns?: string, revision?: number, value?: { mode?: string } }[]
  }
  const namespace = (described.namespaces ?? []).find((item) => item.ns === 'dsh-auto-harness')
  if (namespace?.revision === undefined) throw new Error('settings page has no harness namespace')
  await call(cookie, 'settings/mutate', {
    ns: 'dsh-auto-harness',
    ops: [{ op: 'set', path: ['mode'], value: 'observe' }],
    expectedRevision: namespace.revision,
  })

  const cwd = mkdtempSync(join(tmpdir(), 'dsh-web-exercise-'))
  let created: unknown
  try {
    created = await call(cookie, 'session/create', { request: { cwd } })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!message.includes('interactions')) throw error
    cookie = await connect(token, 'answer')
    created = await call(cookie, 'session/create', { request: { cwd } })
  }
  const sessionId = (created as { sessionId?: string }).sessionId
  if (sessionId === undefined || sessionId.length === 0) throw new Error('session/create returned no session id')

  const firstAccepted = await prompt(cookie, sessionId, 'Reply with the single word ok. Do not use tools.')
  const afterObserve = await call(cookie, 'settings/describe', {}) as {
    namespaces?: { ns?: string, revision?: number }[]
  }
  const revision = (afterObserve.namespaces ?? []).find((item) => item.ns === 'dsh-auto-harness')?.revision
  await call(cookie, 'settings/mutate', {
    ns: 'dsh-auto-harness',
    ops: [{ op: 'set', path: ['mode'], value: 'warn' }],
    expectedRevision: revision,
  })
  const secondAccepted = await prompt(
    cookie,
    sessionId,
    'Call the bash tool now. Set its command argument to git commit -m check. Do not answer with prose.',
  )
  let thirdAccepted: boolean | null = null
  let status = JSON.parse((await request('GET', '/dsh-auto-harness/status', cookie)).text) as StatusBody
  const callsFor = (body: StatusBody): number => (body.ticks ?? [])
    .filter((tick) => tick.sessionId === sessionId)
    .reduce((sum, tick) => sum + (tick.toolCalls ?? 0), 0)
  if (callsFor(status) === 0) {
    thirdAccepted = await prompt(
      cookie,
      sessionId,
      'Use the bash tool. The command string must be exactly: git commit -m check',
    )
    status = JSON.parse((await request('GET', '/dsh-auto-harness/status', cookie)).text) as StatusBody
  }
  const listed = await call(cookie, 'session/list', { _request: {} })
  const ids = Array.isArray((listed as { items?: { sessionId?: string }[] }).items)
    ? (listed as { items: { sessionId?: string }[] }).items.map((item) => item.sessionId)
    : []
  const ticks = (status.ticks ?? []).filter((tick) => tick.sessionId === sessionId).map((tick) => ({
    action: tick.action ?? null,
    level: tick.level ?? null,
    fire: tick.fire === true,
    kind: tick.kind ?? null,
    ruleId: tick.ruleId ?? null,
    mutatedPrimary: tick.mutatedPrimary === false ? false : true,
    toolCalls: tick.toolCalls ?? 0,
  }))
  const probes = (status.probes ?? []).filter((probe) => probe.sessionId === sessionId).map((probe) => ({
    task: probe.task ?? null,
    verdicts: (probe.verdicts ?? []).map((verdict) => ({
      ruleId: verdict.ruleId ?? null,
      pass: verdict.pass === true,
    })),
  }))
  const rules = (status.rules ?? []).map((rule) => ({
    ruleId: rule.ruleId ?? null,
    status: rule.status ?? null,
    tier: rule.tier ?? null,
    stale: rule.stale === true,
  }))
  process.stdout.write(`${JSON.stringify({
    ok: true,
    anonymousStatus: anonymous.status,
    clientHasSettings: client.status === 200 && client.text.includes("name: 'settings.section'"),
    descriptionZhExact: descriptionZh === ZH_DESCRIPTION,
    descriptionEnSlogan: descriptionEn.endsWith('From Harness to Autopilot.'),
    settingsMode: status.settings?.mode ?? null,
    sessionId,
    listed: ids.includes(sessionId),
    promptsAccepted: [firstAccepted, secondAccepted, thirdAccepted],
    ticks,
    probes,
    rules,
    observeNonMutating: ticks.some((tick) => tick.action === 'observe' && tick.mutatedPrimary === false),
    fired: ticks.some((tick) => tick.fire),
    warned: ticks.some((tick) => tick.action === 'warn' || tick.action === 'intervene'),
  })}\n`)
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`${redact(message)}\n`)
  process.exit(1)
})
