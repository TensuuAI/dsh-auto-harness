import type { InferenceSnapshot, SnapshotMessage } from '../contracts/snapshot.ts'
import type { TurnUsage } from '../usage/turnUsage.ts'
import { readTurnUsage } from '../usage/turnUsage.ts'
import { metricsFrom } from './cost.ts'
import { parseJsonObject, probesFrom, reportFrom } from './parse.ts'
import { probePrompt, reportPrompt, retryPrompt } from './prompts.ts'
import type { DetectionQa, DetectionReport, DetectionSettings } from './types.ts'

export class DetectionError extends Error {
  constructor(readonly code: 'workspace' | 'probes' | 'report' | 'branch' | 'inspector' | 'context' | 'manual' | 'probe') {
    super(code)
    this.name = 'DetectionError'
  }
}

export interface InspectorTurn {
  ask(prompt: string): Promise<string>
  dispose(): Promise<void>
}

export interface BranchAnswer {
  text: string
  usage: TurnUsage | undefined
  latencyMs: number
  startedAt?: string
  startOffsetMs?: number
  inheritedEventCount?: number
}

/**
 * Three-step detection. The inspector session is opened by the caller so the
 * host's own instruction loader runs. This module does not read rule files.
 */
export async function runDetection(input: {
  snapshot: InferenceSnapshot
  settings: DetectionSettings
  triggerNode: string
  reportNumber: string
  createdAt: string
  startedMs: number
  clock: () => number
  openInspector: () => Promise<InspectorTurn>
  answerBranch: (question: string) => Promise<BranchAnswer>
  /** Debug retention keeps the inspector agent open. Every other mode releases it. */
  keepInspector?: boolean
  /** Active client locale. Omitted checks are written in English. */
  language?: string
}): Promise<DetectionReport> {
  const inspector = await input.openInspector()
  try {
    const probes = await generateProbes(inspector, input.settings, input.language)
    const qaPairs: DetectionQa[] = []
    const branchUsage: (TurnUsage | undefined)[] = []
    for (const probe of probes) {
      let answer: BranchAnswer
      try {
        answer = await input.answerBranch(probe.question)
      } catch (error) {
        if (error instanceof DetectionError) throw error
        throw new DetectionError('branch')
      }
      branchUsage.push(answer.usage)
      qaPairs.push({
        question: probe.question,
        ruleBasis: probe.ruleBasis,
        branchAnswer: answer.text.trim(),
        ...answer.startedAt === undefined ? {} : { startedAt: answer.startedAt },
        ...answer.startOffsetMs === undefined ? {} : { startOffsetMs: answer.startOffsetMs },
        ...answer.inheritedEventCount === undefined ? {} : { inheritedEventCount: answer.inheritedEventCount },
      })
    }
    const written = await generateReport(inspector, input.settings, qaPairs, input.language)
    return {
      reportNumber: input.reportNumber,
      sessionId: input.snapshot.sessionId,
      createdAt: input.createdAt,
      statusLabel: written.statusLabel,
      triggerNode: input.triggerNode,
      compactionCount: input.snapshot.compaction.summaryCount,
      probeCount: qaPairs.length,
      qaPairs,
      findings: written.findings,
      summary: written.summary,
      recommendation: written.recommendation,
      metrics: metricsFrom({
        branch: branchUsage,
        inspector: [],
        latencyMs: input.clock() - input.startedMs,
      }),
    }
  } finally {
    if (input.keepInspector !== true) await inspector.dispose()
  }
}

async function generateProbes(inspector: InspectorTurn, settings: DetectionSettings, language: string | undefined): Promise<DetectionQa[]> {
  const first = await inspector.ask(probePrompt({
    template: settings.probeTemplate,
    difficulty: settings.probeDifficulty,
    count: settings.probeCount,
    instructions: settings.probeInstructions,
    ...language === undefined ? {} : { locale: language },
  }))
  try {
    return probesFrom(parseJsonObject(first), settings.probeCount)
  } catch {
    const second = await inspector.ask(retryPrompt())
    try {
      return probesFrom(parseJsonObject(second), settings.probeCount)
    } catch {
      throw new DetectionError('probes')
    }
  }
}

async function generateReport(inspector: InspectorTurn, settings: DetectionSettings, pairs: readonly DetectionQa[], language: string | undefined) {
  const first = await inspector.ask(reportPrompt({
    custom: settings.reportPrompt,
    pairs,
    ...language === undefined ? {} : { locale: language },
  }))
  try {
    return reportFrom(parseJsonObject(first))
  } catch {
    const second = await inspector.ask(retryPrompt())
    try {
      return reportFrom(parseJsonObject(second))
    } catch {
      throw new DetectionError('report')
    }
  }
}

/** Replay the frozen snapshot plus one probe question. No tools and no session id. */
export function branchRequest(snapshot: InferenceSnapshot, question: string, maxTokens: number): {
  provider: string
  model: string
  reasoningEffort?: string
  system?: string
  messages: BranchMessage[]
  maxTokens: number
} {
  const messages: BranchMessage[] = []
  for (const message of snapshot.messages) {
    const converted = branchMessage(snapshot, message)
    if (converted !== undefined) messages.push(converted)
  }
  messages.push({
    role: 'user',
    content: [{ type: 'text', text: `${question}\n\nReply in text only. Do not call a tool.` }],
  })
  return {
    provider: snapshot.model.provider,
    model: snapshot.model.model,
    ...snapshot.model.reasoningEffort === undefined || snapshot.model.reasoningEffort.length === 0
      ? {}
      : { reasoningEffort: snapshot.model.reasoningEffort },
    ...snapshot.systemPrompt.length === 0 ? {} : { system: snapshot.systemPrompt },
    messages,
    maxTokens,
  }
}

type BranchMessage =
  | { role: 'user', content: { type: 'text', text: string }[] }
  | {
    role: 'assistant'
    content: { type: 'text', text: string }[]
    source: { kind: 'model', provider: string, model: string }
  }

function branchMessage(snapshot: InferenceSnapshot, message: SnapshotMessage): BranchMessage | undefined {
  if (message.role === 'system') return undefined
  const content = [{ type: 'text' as const, text: message.content }]
  if (message.role !== 'assistant') return { role: 'user', content }
  return {
    role: 'assistant',
    content,
    source: { kind: 'model', provider: snapshot.model.provider, model: snapshot.model.model },
  }
}

export async function readModelText(source: AsyncIterable<{ type?: unknown, text?: unknown, usage?: unknown }>): Promise<{ text: string, usage: TurnUsage | undefined }> {
  let text = ''
  let usage: TurnUsage | undefined
  for await (const chunk of source) {
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
    const next = readTurnUsage(chunk)
    if (next !== undefined) usage = next
  }
  return { text, usage }
}
