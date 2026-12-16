/**
 * Two real DeepSeek requests that share a prefix: a parent turn, then a
 * disposable seeded fork. Usage comes from provider chunks. Prompt text stays
 * out of the JSONL and the stdout report.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionLogOffset, type SessionEvent, type SessionId } from '@deepseek-ai/dsh-session'
import { bootProductionProfile } from '../../../dsh/packages/test-support/loader-smoke/tests/fixtures/production-profile.ts'
import { apply } from '../../src/observe/plugin.ts'
import { measureForkPrefix } from '../../src/observe/forkMeasure.ts'
import type { InferenceSnapshot } from '../../src/contracts/snapshot.ts'
import { cacheHitRate } from '../../src/usage/cacheHitRate.ts'

const MODEL = 'deepseek-flash'
const REASONING = 'off'
const MAX_TOKENS = 32
const TURN_TIMEOUT_MS = 180_000

export interface BenchRoute {
  provider: 'deepseek-account' | 'deepseek-official'
  accountGrant: boolean
  storeKey: boolean
  envKey: boolean
}

interface UsageSample {
  sessionId: string
  phase: 'parent' | 'fork'
  provider: string
  model: string
  purpose: string | null
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  reasoningTokens: number | null
  totalTokens: number | null
  latencyMs: number
  failed: string | null
}

function redact(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/token=[^\s&]+/gi, 'token=[redacted]')
    .replace(/api[_-]?key["']?\s*[:=]\s*\S+/gi, 'api_key=[redacted]')
    .replace(/Rule \d+:[^\n]*/g, '[prompt]')
    .replace(/reply with exactly the word \w+/gi, '[prompt]')
    .slice(0, 400)
}

function optionalNumber(usage: object, key: string): number | null {
  if (!Object.hasOwn(usage, key)) return null
  const value = (usage as Record<string, unknown>)[key]
  return typeof value === 'number' ? value : null
}

function parentTask(): string {
  const rules = Array.from({ length: 40 }, (_, index) => (
    `Rule ${String(index + 1)}: keep every answer short and factual.`
  ))
  return [
    'When the user says ping, reply with exactly the word pong.',
    ...rules,
    'ping',
    'Do not use tools.',
  ].join('\n')
}

function overlayFor(provider: string): string {
  const source = fileURLToPath(new URL('./overlay.patch.yml', import.meta.url))
  if (provider === 'deepseek-account') return source
  const plugin = fileURLToPath(new URL('./root-agent.ts', import.meta.url))
  const text = readFileSync(source, 'utf8')
    .replace('provider: deepseek-account', `provider: ${provider}`)
    .replace('name: ./root-agent.ts', `name: ${plugin}`)
  const dest = join(tmpdir(), `cache-bench-${provider}.patch.yml`)
  writeFileSync(dest, text)
  return dest
}

function lastSnapshot(snapshots: readonly InferenceSnapshot[], sessionId: string): InferenceSnapshot | undefined {
  for (let index = snapshots.length - 1; index >= 0; index -= 1) {
    const snapshot = snapshots[index]
    if (snapshot?.sessionId === sessionId) return snapshot
  }
  return undefined
}

async function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), TURN_TIMEOUT_MS)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export async function runBench(route: BenchRoute): Promise<void> {
  const project = mkdtempSync(join(tmpdir(), 'dsh-cache-bench-'))
  const agentsHome = join(project, '.agents-home')
  mkdirSync(agentsHome, { recursive: true })
  mkdirSync(join(project, '.sessions'), { recursive: true })
  mkdirSync(join(project, '.git'), { recursive: true })
  process.chdir(project)
  process.env.DSH_AGENTS_HOME = agentsHome
  process.env.DSH_TELEMETRY_DISABLED = '1'

  const samples: UsageSample[] = []
  const agentErrors: string[] = []
  let phase: 'parent' | 'fork' = 'parent'
  const ctx = await bootProductionProfile({
    binName: 'dsh-auto-harness-cache-bench',
    profile: 'headless',
    overlayPaths: [overlayFor(route.provider)],
  })

  try {
    ctx.on('agent/error', ({ error }) => {
      const message = error instanceof Error ? error.message : String(error)
      agentErrors.push(redact(message))
    })
    ctx.on('llm/stream', async function* (options, next) {
      const started = performance.now()
      let usage: object | undefined
      let failed: string | null = null
      try {
        for await (const chunk of next()) {
          if (chunk.type === 'usage' && chunk.usage !== undefined) usage = chunk.usage
          yield chunk
        }
      } catch (error) {
        failed = redact(error instanceof Error ? error.message : String(error))
        throw error
      } finally {
        samples.push({
          sessionId: String(options.sessionId ?? ''),
          phase,
          provider: String(options.provider ?? route.provider),
          model: String(options.model ?? MODEL),
          purpose: options.purpose === undefined ? null : String(options.purpose),
          inputTokens: usage === undefined ? null : optionalNumber(usage, 'inputTokens'),
          outputTokens: usage === undefined ? null : optionalNumber(usage, 'outputTokens'),
          cacheReadTokens: usage === undefined ? null : optionalNumber(usage, 'cacheReadTokens'),
          cacheWriteTokens: usage === undefined ? null : optionalNumber(usage, 'cacheWriteTokens'),
          reasoningTokens: usage === undefined ? null : optionalNumber(usage, 'reasoningTokens'),
          totalTokens: usage === undefined ? null : optionalNumber(usage, 'totalTokens'),
          latencyMs: Math.round(performance.now() - started),
          failed,
        })
      }
    })
    const capture = apply(ctx, { runId: 'cache-bench' })
    const parent = ctx.agents.list().find((agent) => agent.session.id.startsWith('harness-cache-'))
    if (parent === undefined) throw new Error('cache bench root agent did not start')

    parent.followup(createUserMessage({
      content: [{ type: 'text', text: parentTask() }],
      source: { kind: 'user' },
    }))
    await withTimeout(parent.whenIdle(), 'parent turn')
    if (agentErrors.length > 0) throw new Error(`parent turn failed: ${agentErrors.join(' | ')}`)

    const parentEvents = parent.session.snapshotEvents()
    const parentSnapshot = lastSnapshot(capture.snapshotLog(), parent.session.id)
    if (parentSnapshot === undefined) throw new Error('parent llm/stream produced no snapshot')
    if (!parentEvents.some((event) => event.type === 'turn/end')) {
      throw new Error('parent session has no turn/end')
    }

    phase = 'fork'
    const measurement = await measureForkPrefix({
      parent: parentSnapshot,
      events: parentEvents,
      capture,
      factory: {
        async create(options) {
          const sessionId = brandString<SessionId>(options.sessionId)
          const handle = await ctx.agents.create({
            sessionId,
            seed: options.seed as SessionEvent[],
            inheritedEventCount: SessionLogOffset(options.inheritedEventCount),
            meta: { isSeeded: true, cwd: project },
            parentSource: {
              sessionId: brandString<SessionId>(options.parentSource.sessionId),
              endSeq: SessionLogOffset(options.parentSource.endSeq),
            },
            agentOptions: {
              provider: route.provider,
              model: MODEL,
              reasoningEffort: brandString<ReasoningEffortId>(REASONING),
              maxTokens: MAX_TOKENS,
            },
          })
          const child: Agent = handle.agent
          child.followup(createUserMessage({
            content: [{ type: 'text', text: 'ping\nDo not use tools.' }],
            source: { kind: 'user' },
          }))
          await withTimeout(child.whenIdle(), 'fork turn')
          const snapshot = lastSnapshot(capture.snapshotLog(), child.session.id)
          if (snapshot === undefined) throw new Error('fork llm/stream produced no snapshot')
          return { sessionId: child.session.id, snapshot }
        },
      },
    })
    if (agentErrors.length > 0) throw new Error(`fork turn failed: ${agentErrors.join(' | ')}`)

    const fidelity = measurement.fidelity
    const snapshots = capture.snapshotLog()
    const snapshotCursor = new Map<string, number>()
    const rows = samples.map((sample) => {
      const role = sample.phase
      const sessionSnapshots = snapshots.filter((item) => item.sessionId === sample.sessionId)
      const cursor = snapshotCursor.get(sample.sessionId) ?? 0
      snapshotCursor.set(sample.sessionId, cursor + 1)
      const snapshot = sessionSnapshots[cursor] ?? sessionSnapshots[sessionSnapshots.length - 1]
      return {
        type: 'usage',
        v: 1,
        role,
        provider: sample.provider,
        model: sample.model,
        purpose: sample.purpose,
        inputTokens: sample.inputTokens,
        outputTokens: sample.outputTokens,
        cacheReadTokens: sample.cacheReadTokens,
        cacheWriteTokens: sample.cacheWriteTokens,
        reasoningTokens: sample.reasoningTokens,
        totalTokens: sample.totalTokens,
        latencyMs: sample.latencyMs,
        prefixHash: snapshot?.prefixHash ?? null,
        cacheHitRate: cacheHitRate(sample.inputTokens, sample.cacheReadTokens, sample.cacheWriteTokens),
        credential: {
          accountGrant: route.accountGrant,
          storeKey: route.storeKey,
          envKey: route.envKey,
        },
      }
    })
    const fidelityRow = {
      type: 'fidelity',
      v: 1,
      inputEqual: false as const,
      ok: fidelity.ok,
      extendsPrefix: fidelity.extendsPrefix,
      prefixHashEqual: fidelity.prefixHashEqual,
      storedHashesMatch: fidelity.storedHashesMatch,
      modelMatch: fidelity.modelMatch,
      systemPromptMatch: fidelity.systemPromptMatch,
      toolsMatch: fidelity.toolsMatch,
      compactionMatch: fidelity.compactionMatch,
      sharedMessageCount: fidelity.sharedMessageCount,
      appendedMessageCount: fidelity.appendedMessageCount,
      mismatchPaths: fidelity.mismatches.map((mismatch) => mismatch.path),
      parentPrefixHash: fidelity.parentPrefixHash,
      childPrefixHash: fidelity.childPrefixHash,
      sharedPrefixHash: fidelity.sharedPrefixHash,
    }
    const jsonlPath = process.env.CACHE_BENCH_JSONL
      ?? fileURLToPath(new URL('./last-run.jsonl', import.meta.url))
    const body = [...rows, fidelityRow].map((row) => JSON.stringify(row)).join('\n')
    writeFileSync(jsonlPath, `${body}\n`)
    process.stdout.write(`${JSON.stringify({ ok: true, jsonl: jsonlPath, rows, fidelity: fidelityRow })}\n`)
  } finally {
    await ctx.fiber.dispose()
  }
}
