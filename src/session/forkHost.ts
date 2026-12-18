import { readBranchInputFromSession } from '../reports/branchInput.ts'
import type { TurnUsage } from '../usage/turnUsage.ts'
import { appendLiveDescriptor, type LiveDescriptorSession } from './descriptor.ts'
import { assertProbeContext, probeAgentOptions, probeCutFrom, probeMeta, type ProbeForkRequest, type ProbeSession } from './probe.ts'
import type { ProbeCutEvent } from './cuts.ts'

/** Appended to the probe question so the model answers in text. Also the turn boundary. */
export const PROBE_REPLY_INSTRUCTION = 'Reply in text only. Do not call a tool.'

export function probeQuestionText(question: string): string {
  return `${question}\n\n${PROBE_REPLY_INSTRUCTION}`
}

/** The probe turn produced no assistant text of its own. Inherited history is not an answer. */
export class ProbeTurnError extends Error {
  constructor() {
    super('probe produced no new answer')
    this.name = 'ProbeTurnError'
  }
}

interface ProbeMessage {
  role?: string
  content?: unknown
  id?: string
}

interface ProbeAgent {
  id?: string
  followup(message: unknown): void
  whenIdle(): Promise<void>
  cancel(cause: { kind: 'hook', reason: string }): void
  session?: LiveDescriptorSession & {
    header?: { origin?: unknown, parentSession?: unknown }
    deriveMessages?: () => readonly ProbeMessage[]
    toolHistory?: () => { tools?: readonly { name?: string, description?: string, parameters?: unknown }[] }
  }
  model?: { current?: () => { provider?: string, model?: string } | undefined }
}

export interface ProbeForkHost {
  readEvents(parentSessionId: string): Promise<readonly ProbeCutEvent[]>
  forkData(parentSessionId: string, childSessionId: string, at: number, meta: ReturnType<typeof probeMeta>): Promise<unknown>
  createFromData(data: unknown, options: {
    mode: 'create'
    agentOptions: ReturnType<typeof probeAgentOptions>
    setup: (scope: unknown, agent: ProbeAgent) => Promise<void>
  }): Promise<{ agent: ProbeAgent, dispose(): Promise<void> }>
  /** Mount the parent preset before the probe asks. Optional when the host has no preset service. */
  mountPreset?(parentSessionId: string): Promise<((scope: unknown, agent: ProbeAgent) => Promise<void>) | undefined>
  noteInternal(sessionId: string): void
  track?(sessionId: string, agent: ProbeAgent): void
  takeUsage(sessionId: string): TurnUsage | undefined
}

/**
 * Fork one hidden probe. The cut matches session-controller fork rules, then
 * `session.data.fork` stamps `origin: 'subagent'` because `sessionController.fork`
 * only accepts `side`. The answer is read here and is not written into the parent.
 */
export async function openProbeFork(host: ProbeForkHost, request: ProbeForkRequest): Promise<ProbeSession> {
  host.noteInternal(request.childSessionId)
  const events = await host.readEvents(request.parentSessionId)
  const at = probeCutFrom(events, request)
  const preset = host.mountPreset === undefined ? undefined : await host.mountPreset(request.parentSessionId)
  const data = await host.forkData(request.parentSessionId, request.childSessionId, at, probeMeta(request))
  const handle = await host.createFromData(data, {
    mode: 'create',
    agentOptions: probeAgentOptions(request),
    setup: async (scope, agent) => {
      if (preset !== undefined) await preset(scope, agent)
      const agentId = agent.id
      if (typeof agentId === 'string' && agentId.length > 0 && agentId !== request.parentSessionId) {
        host.noteInternal(agentId)
      }
    },
  })
  const agentId = handle.agent.id
  if (typeof agentId === 'string' && agentId.length > 0 && agentId !== request.parentSessionId) {
    host.noteInternal(agentId)
  }
  const header = handle.agent.session?.header
  const current = handle.agent.model?.current?.()
  try {
    assertProbeContext({
      origin: header?.origin,
      parentSessionId: header?.parentSession,
      expectedParent: request.parentSessionId,
      ...current?.provider === undefined ? {} : { provider: current.provider },
      ...current?.model === undefined ? {} : { model: current.model },
      expectedProvider: request.provider,
      expectedModel: request.model,
    })
  } catch (error) {
    await handle.dispose()
    throw error
  }
  try {
    appendLiveDescriptor(handle.agent.session, 'answer', request.answerIndex ?? 1)
  } catch (error) {
    await handle.dispose()
    throw error
  }
  host.track?.(request.childSessionId, handle.agent)
  const branchInput = readBranchInputFromSession(handle.agent.session)
  return {
    sessionId: request.childSessionId,
    ...branchInput === undefined ? {} : { branchInput },
    ask: async (question) => {
      const injectedId = `harness-msg-${request.childSessionId}`
      handle.agent.followup({
        id: injectedId,
        role: 'user',
        content: [{ type: 'text', text: probeQuestionText(question) }],
        source: { kind: 'user' },
      })
      await idle(handle.agent)
      const usage = host.takeUsage(request.childSessionId) ?? (typeof agentId === 'string' ? host.takeUsage(agentId) : undefined)
      const inherited = handle.agent.session?.inheritedEventCount
      return {
        text: probeTurnAnswer(handle.agent.session, injectedId),
        ...usage === undefined ? {} : { usage },
        ...typeof inherited === 'number' && Number.isSafeInteger(inherited) && inherited >= 0
          ? { inheritedEventCount: inherited }
          : {},
      }
    },
    dispose: () => handle.dispose(),
  }
}

async function idle(agent: ProbeAgent): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      agent.whenIdle(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          try {
            agent.cancel({ kind: 'hook', reason: 'probe session timed out' })
          } catch {
            // Already idle or already cancelled.
          }
          reject(new Error('probe session timed out'))
        }, 150_000)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/**
 * Assistant text written after this probe's own user message.
 * Text at or before `inheritedEventCount` belongs to the forked prefix and is ignored.
 */
export function probeTurnAnswer(
  session: ProbeAgent['session'],
  injectedId: string,
): string {
  const inherited = session?.inheritedEventCount ?? 0
  const events = session?.snapshotEvents?.() ?? []
  const userSeq = latestInjectedUserSeq(events, inherited, injectedId)
  if (userSeq !== undefined) {
    const fromEvents = assistantTextAfter(events, userSeq)
    if (fromEvents !== undefined) return fromEvents
  }
  const fromMessages = assistantTextAfterUser(session?.deriveMessages?.() ?? [], injectedId)
  if (fromMessages !== undefined) return fromMessages
  throw new ProbeTurnError()
}

function latestInjectedUserSeq(
  events: readonly { type: string, seq: number, id?: unknown, data?: unknown }[],
  inheritedEventCount: number,
  injectedId: string,
): number | undefined {
  let userSeq: number | undefined
  for (const event of events) {
    if (event.type !== 'user/message' || event.seq < inheritedEventCount) continue
    const message = messageParts(event)
    if (!isInjectedUser(message.id, message.text, injectedId)) continue
    if (userSeq === undefined || event.seq > userSeq) userSeq = event.seq
  }
  return userSeq
}

function assistantTextAfter(
  events: readonly { type: string, seq: number, id?: unknown, data?: unknown }[],
  userSeq: number,
): string | undefined {
  const parts: string[] = []
  for (const event of events) {
    if (event.type !== 'assistant/message' || event.seq <= userSeq) continue
    const text = messageParts(event).text
    if (text.length > 0) parts.push(text)
  }
  return parts.length === 0 ? undefined : parts.join('\n')
}

function assistantTextAfterUser(messages: readonly ProbeMessage[], injectedId: string): string | undefined {
  let boundary = -1
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index]
    if (message?.role !== 'user') continue
    const text = blockText(message.content).trim()
    if (!isInjectedUser(message.id, text, injectedId)) continue
    boundary = index
  }
  if (boundary < 0) return undefined
  const parts: string[] = []
  for (let index = boundary + 1; index < messages.length; index += 1) {
    const message = messages[index]
    if (message?.role !== 'assistant') continue
    const text = blockText(message.content).trim()
    if (text.length > 0) parts.push(text)
  }
  return parts.length === 0 ? undefined : parts.join('\n')
}

function isInjectedUser(id: string | undefined, text: string, injectedId: string): boolean {
  if (id === injectedId) return true
  return text.includes(PROBE_REPLY_INSTRUCTION)
}

function messageParts(event: { id?: unknown, data?: unknown }): { id?: string, text: string } {
  const data = typeof event.data === 'object' && event.data !== null
    ? event.data as { id?: unknown, content?: unknown, message?: { id?: unknown, content?: unknown } }
    : undefined
  const id = firstId(event.id, data?.id, data?.message?.id)
  const text = blockText(data?.content ?? data?.message?.content).trim()
  return { ...id === undefined ? {} : { id }, text }
}

function firstId(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) return value
  }
  return undefined
}

function blockText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const block of content) {
    if (typeof block === 'object' && block !== null && (block as { type?: unknown }).type === 'text' && typeof (block as { text?: unknown }).text === 'string') {
      text += (block as { text: string }).text
    }
  }
  return text
}
