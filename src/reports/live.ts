import { randomUUID } from 'node:crypto'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { TurnUsage } from '../usage/turnUsage.ts'
import { metricsFrom, overCostCap } from './cost.ts'
import { crossedTokenNode } from './nodes.ts'
import { branchRequest, DetectionError, readModelText, runDetection } from './run.ts'
import { splitRoute } from './settings.ts'
import type { ReportStore } from './store.ts'
import type { DetectionReport, DetectionSettings } from './types.ts'

const BRANCH_TOKENS = 1024
const INSPECTOR_TOKENS = 1536

interface AgentLike {
  id?: string
  followup(message: unknown): void
  whenIdle(): Promise<void>
  cancel(cause: { kind: 'hook', reason: string }): void
  session?: { deriveMessages?: () => readonly { role?: string, content?: unknown }[] }
}

interface AgentHandleLike {
  agent: AgentLike
  dispose(): Promise<void>
}

export interface LivePorts {
  cwdFor(sessionId: string): string | undefined
  createAgent(input: {
    sessionId: string
    cwd: string
    provider: string
    model: string
    maxTokens: number
    reasoningEffort?: string
  }): Promise<AgentHandleLike>
  stream(request: object): AsyncIterable<{ type?: unknown, text?: unknown, usage?: unknown }>
  listModels(): Promise<string[]>
}

/**
 * Runs a report when the host services are bound.
 * Internal model calls are marked so the observe listener does not start another check.
 */
export class LiveDetection {
  private ports: LivePorts | undefined
  private readonly internal = new WeakSet<object>()
  private readonly inspectors = new Map<string, AgentLike>()
  private branchUsage: TurnUsage[] = []
  private inspectorUsage: TurnUsage[] = []
  private busy = false

  constructor(
    private readonly store: ReportStore,
    private readonly settings: () => DetectionSettings,
    private readonly now: () => string,
    private readonly clock: () => number,
  ) {}

  bind(ports: LivePorts): void {
    this.ports = ports
  }

  ready(): boolean {
    return this.ports !== undefined
  }

  claims(request: object): boolean {
    return this.internal.has(request)
  }

  isInspector(sessionId: string | undefined): boolean {
    return sessionId !== undefined && this.inspectors.has(sessionId)
  }

  noteInspectorUsage(usage: TurnUsage): void {
    this.inspectorUsage.push(usage)
  }

  cancelInspector(sessionId: string): void {
    const agent = this.inspectors.get(sessionId)
    if (agent === undefined) return
    try {
      agent.cancel({ kind: 'hook', reason: 'detection session answers in text and does not run tools' })
    } catch {
      // The turn may already be idle.
    }
  }

  async listModels(): Promise<string[]> {
    if (this.ports === undefined) return []
    try {
      return await this.ports.listModels()
    } catch {
      return []
    }
  }

  async run(snapshot: InferenceSnapshot, triggerNode: string): Promise<DetectionReport> {
    if (this.ports === undefined) throw new DetectionError('inspector')
    if (this.busy) throw new DetectionError('inspector')
    const settings = this.settings()
    this.busy = true
    try {
      const report = await this.execute(snapshot, triggerNode, settings)
      this.store.append(report)
      this.store.markNode(snapshot.sessionId, triggerNode)
      return report
    } finally {
      this.busy = false
    }
  }

  /** Automatic nodes only. Manual checks call {@link run} even when the cap is spent. */
  async runAutomatic(snapshot: InferenceSnapshot): Promise<void> {
    if (this.ports === undefined || this.busy) return
    const settings = this.settings()
    if (!settings.enabled) return
    if (overCostCap(this.store.spentExtraTokens(snapshot.sessionId), snapshot.prefixBytes, settings.extraCostCap)) return
    if (settings.detectCompaction && this.store.compactionEdge(snapshot.sessionId, snapshot.compaction.summaryCount)) {
      await this.run(snapshot, 'compaction')
      return
    }
    const token = crossedTokenNode(snapshot.prefixBytes, settings.tokenNodes, this.store.firedNodes(snapshot.sessionId))
    if (token !== undefined) await this.run(snapshot, token)
  }

  private async execute(snapshot: InferenceSnapshot, triggerNode: string, settings: DetectionSettings): Promise<DetectionReport> {
    const ports = this.ports
    if (ports === undefined) throw new DetectionError('inspector')
    const cwd = ports.cwdFor(snapshot.sessionId)
    if (cwd === undefined) throw new DetectionError('workspace')
    const route = splitRoute(settings.inspectorModel, { provider: snapshot.model.provider, model: snapshot.model.model })
    this.branchUsage = []
    this.inspectorUsage = []
    const started = this.clock()
    const report = await runDetection({
      snapshot,
      settings,
      triggerNode,
      reportNumber: this.store.nextNumber(),
      createdAt: this.now(),
      startedMs: started,
      clock: this.clock,
      openInspector: () => this.openInspector(ports, cwd, route.provider, route.model, settings.inspectorReasoningEffort),
      answerBranch: (question) => this.answerBranch(ports, snapshot, question),
    })
    report.metrics = metricsFrom({
      branch: this.branchUsage,
      inspector: this.inspectorUsage,
      latencyMs: this.clock() - started,
    })
    return report
  }

  private async openInspector(ports: LivePorts, cwd: string, provider: string, model: string, reasoningEffort: string) {
    const sessionId = `harness-inspector-${randomUUID()}`
    const handle = await ports.createAgent({
      sessionId,
      cwd,
      provider,
      model,
      maxTokens: INSPECTOR_TOKENS,
      ...reasoningEffort.length === 0 ? {} : { reasoningEffort },
    })
    this.inspectors.set(sessionId, handle.agent)
    return {
      ask: async (prompt: string): Promise<string> => {
        handle.agent.followup({
          id: `harness-msg-${randomUUID()}`,
          role: 'user',
          content: [{ type: 'text', text: prompt }],
          source: { kind: 'user' },
        })
        await idle(handle.agent)
        return lastAssistantText(handle.agent)
      },
      dispose: async (): Promise<void> => {
        this.inspectors.delete(sessionId)
        await handle.dispose()
      },
    }
  }

  private async answerBranch(ports: LivePorts, snapshot: InferenceSnapshot, question: string) {
    const request = branchRequest(snapshot, question, BRANCH_TOKENS)
    this.internal.add(request)
    const started = this.clock()
    const read = await readModelText(ports.stream(request))
    if (read.usage !== undefined) this.branchUsage.push(read.usage)
    return { text: read.text, usage: read.usage, latencyMs: this.clock() - started }
  }
}

async function idle(agent: AgentLike): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      agent.whenIdle(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          try {
            agent.cancel({ kind: 'hook', reason: 'detection session timed out' })
          } catch {
            // Already idle or already cancelled.
          }
          reject(new DetectionError('inspector'))
        }, 150_000)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function lastAssistantText(agent: AgentLike): string {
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
