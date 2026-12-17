import type { TurnUsage } from '../usage/turnUsage.ts'
import { appendLiveDescriptor, type LiveDescriptorSession } from './descriptor.ts'
import { assertProbeContext, probeAgentOptions, probeCutFrom, probeMeta, type ProbeForkRequest, type ProbeSession } from './probe.ts'
import type { ProbeCutEvent } from './cuts.ts'

interface ProbeAgent {
  id?: string
  followup(message: unknown): void
  whenIdle(): Promise<void>
  cancel(cause: { kind: 'hook', reason: string }): void
  session?: LiveDescriptorSession & {
    header?: { origin?: unknown, parentSession?: unknown }
    deriveMessages?: () => readonly { role?: string, content?: unknown }[]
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
  return {
    sessionId: request.childSessionId,
    ask: async (question) => {
      handle.agent.followup({
        id: `harness-msg-${request.childSessionId}`,
        role: 'user',
        content: [{ type: 'text', text: `${question}\n\nReply in text only. Do not call a tool.` }],
        source: { kind: 'user' },
      })
      await idle(handle.agent)
      const usage = host.takeUsage(request.childSessionId) ?? (typeof agentId === 'string' ? host.takeUsage(agentId) : undefined)
      return {
        text: lastText(handle.agent),
        ...usage === undefined ? {} : { usage },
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

function lastText(agent: ProbeAgent): string {
  const messages = agent.session?.deriveMessages?.() ?? []
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role !== 'assistant') continue
    const text = blockText(message.content).trim()
    if (text.length > 0) return text
  }
  return ''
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
