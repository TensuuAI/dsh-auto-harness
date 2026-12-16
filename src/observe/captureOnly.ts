import { isJsonValue, type JsonValue } from '../contracts/json.ts'
import type { StreamChunkLike } from './types.ts'

export interface InterceptedToolCall {
  id: string
  name: string
  arguments: JsonValue
  command?: string
}

interface PartialCall {
  id: string
  name: string
  arguments: string
}

function parsedArguments(raw: string): JsonValue {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (isJsonValue(parsed)) return parsed
  } catch {
    // Fall through to the raw string.
  }
  return raw
}

function commandOf(name: string, args: JsonValue): string | undefined {
  if (name !== 'bash' && name !== 'shell') return undefined
  if (typeof args === 'object' && args !== null && !Array.isArray(args)) {
    const command = args['command']
    if (typeof command === 'string') return command
  }
  return undefined
}

export function interceptedToolCall(id: string, name: string, raw: string): InterceptedToolCall {
  const args = parsedArguments(raw)
  const call: InterceptedToolCall = { id, name, arguments: args }
  const command = commandOf(name, args)
  if (command !== undefined) call.command = command
  return call
}

/**
 * Forward a model stream except tool-call chunks.
 * Those calls are reported to `onTool` and are not yielded, so a parent loop
 * that only dispatches tool calls present in the stream does not log `tool/call`.
 * A `tool-calls` finish is rewritten to `stop` without mutating the original chunk.
 */
export async function* forwardCaptureOnly(
  source: AsyncIterable<StreamChunkLike>,
  onTool: (call: InterceptedToolCall) => void,
): AsyncGenerator<StreamChunkLike> {
  const partials = new Map<number, PartialCall>()
  const recorded = new Set<string>()
  const remember = (call: InterceptedToolCall): void => {
    if (recorded.has(call.id)) return
    recorded.add(call.id)
    onTool(call)
  }
  for await (const chunk of source) {
    if (chunk.type === 'block-start' && chunk.blockType === 'tool-call') continue
    if (chunk.type === 'tool-call-delta') {
      const index = chunk.index ?? -1
      const current = partials.get(index) ?? { id: chunk.id ?? '', name: chunk.name ?? '', arguments: '' }
      if (chunk.id !== undefined && chunk.id.length > 0) current.id = chunk.id
      if (chunk.name !== undefined && chunk.name.length > 0) current.name = chunk.name
      current.arguments += chunk.argumentsDelta ?? ''
      partials.set(index, current)
      continue
    }
    if (chunk.type === 'block-end' && chunk.block?.type === 'tool-call') {
      const block = chunk.block
      if (block.id !== undefined && block.name !== undefined) {
        remember(interceptedToolCall(block.id, block.name, block.arguments ?? ''))
      }
      if (chunk.index !== undefined) partials.delete(chunk.index)
      continue
    }
    if (chunk.type === 'finish' && chunk.reason?.kind === 'tool-calls') {
      yield { type: 'finish', reason: { kind: 'stop' } }
      continue
    }
    yield chunk
  }
  for (const partial of partials.values()) {
    if (partial.id.length === 0 || partial.name.length === 0) continue
    remember(interceptedToolCall(partial.id, partial.name, partial.arguments))
  }
}
