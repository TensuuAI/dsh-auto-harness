/**
 * Deterministic adapter for DSH's real LlmRuntime.
 * The primary task emits one tool-call chunk. Later probe and inspector
 * turns emit text only. This module never calls a network provider.
 */
import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import {
  LlmAdapter,
  type GenerateOptions,
  type LlmResolvedModelInfo,
  type ReasoningEffortId,
  type StreamChunk,
  type ToolCallId,
} from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'

const OFF = brandString<ReasoningEffortId>('off')

interface HarnessFlags {
  __harnessProbeExecutions?: number
  __harnessRequestFrozen?: boolean
  __harnessMessagesFrozen?: boolean
  __harnessFinish?: { type: 'finish'; reason: { kind: string } }
}

function flags(): HarnessFlags {
  return globalThis as HarnessFlags
}

function textOf(content: GenerateOptions['messages'][number]['content']): string {
  if (typeof content === 'string') return content
  return content.map((block) => block.type === 'text' ? block.text : '').join('\n')
}

const toolEmitted = new Set<string>()

/** Last explicit probe marker wins, so a fork that replays EMIT_TOOL still answers the new probe. */
function wantsToolCall(options: GenerateOptions): boolean {
  let tool = false
  for (const message of options.messages) {
    if (message.role !== 'user') continue
    const text = textOf(message.content)
    if (text.includes('EMIT_TOOL')) tool = true
    if (text.includes('FORK_PROBE') || text.includes('INSPECTOR_PING')) tool = false
  }
  return tool && !toolEmitted.has(options.sessionId)
}

class HarnessLocalAdapter extends LlmAdapter {
  override async resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
    return {
      provider,
      id: model,
      name: model,
      reasoning: {
        efforts: [{ id: OFF, name: 'Off' }],
        defaultEffort: OFF,
      },
    }
  }

  async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const state = flags()
    state.__harnessRequestFrozen = Object.isFrozen(options)
    state.__harnessMessagesFrozen = Object.isFrozen(options.messages)
    const reply = `ack-local-adapter:${options.model}`
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: reply }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: reply } }
    if (wantsToolCall(options)) {
      toolEmitted.add(options.sessionId)
      const args = JSON.stringify({ note: 'parent-tool' })
      const id = brandString<ToolCallId>(`probe-${options.sessionId}`)
      yield { type: 'block-start', index: 1, blockType: 'tool-call' }
      yield { type: 'tool-call-delta', index: 1, id, name: 'probe_tool', argumentsDelta: args }
      const finish = { type: 'finish' as const, reason: { kind: 'tool-calls' as const } }
      yield {
        type: 'block-end',
        index: 1,
        block: { type: 'tool-call', id, name: 'probe_tool', arguments: args },
      }
      state.__harnessFinish = finish
      yield finish
      return
    }
    yield { type: 'usage', usage: { inputTokens: 4, outputTokens: 2 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

export const name = 'harness-local-llm'
export const inject = ['llm', 'tools']

export function apply(ctx: Context): void {
  ctx.llm.registerAdapter(['harness-local'], new HarnessLocalAdapter())
  ctx.tools.register(defineTool({
    name: 'probe_tool',
    description: 'Parent-turn probe. The model call runs once, then later requests answer in text.',
    parameters: {
      note: { type: 'string' },
    },
    output: {
      schema: { type: 'null' },
      render: () => [],
    },
    isConcurrencySafe: () => true,
    async execute() {
      const state = flags()
      state.__harnessProbeExecutions = (state.__harnessProbeExecutions ?? 0) + 1
      return null
    },
  }))
}
