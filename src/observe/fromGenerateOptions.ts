import { ContractError, isJsonValue, type JsonValue } from '../contracts/json.ts'
import type { SnapshotMessage, SnapshotTool, SnapshotToolCall } from '../contracts/snapshot.ts'
import type { ContentBlockLike, GenerateOptionsLike, RequestMessageLike, ToolSchemaLike } from './types.ts'

function parseArguments(raw: string): JsonValue {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (isJsonValue(parsed)) return parsed
  } catch {
    // Keep the raw model string when it is not JSON.
  }
  return raw
}

function blockText(block: ContentBlockLike): string {
  if (block.type === 'text' || block.type === 'reasoning') return block.text ?? ''
  if (block.type === 'tool-addition') return block.toolName ? `tool added: ${block.toolName}` : ''
  if (block.type === 'tool-removal') return block.toolName ? `tool removed: ${block.toolName}` : ''
  if (block.type === 'image') return '[image]'
  if (block.type === 'file') return '[file]'
  return ''
}

export function contentText(content: RequestMessageLike['content']): string {
  if (typeof content === 'string') return content
  return content.map(blockText).filter((part) => part.length > 0).join('\n')
}

function toolCallsOf(content: RequestMessageLike['content']): SnapshotToolCall[] | undefined {
  if (typeof content === 'string') return undefined
  const calls = content.flatMap((block) => {
    if (block.type !== 'tool-call' || block.id === undefined || block.name === undefined) return []
    return [{
      id: block.id,
      name: block.name,
      arguments: parseArguments(block.arguments ?? ''),
    }]
  })
  return calls.length > 0 ? calls : undefined
}

function toMessage(message: RequestMessageLike): SnapshotMessage {
  if (message.role !== 'user' && message.role !== 'assistant' && message.role !== 'tool' && message.role !== 'developer') {
    throw new ContractError(`unsupported message role "${message.role}"`)
  }
  const role = message.role === 'developer' ? 'user' : message.role
  const toolCalls = message.role === 'assistant' ? toolCallsOf(message.content) : undefined
  const snapshot: SnapshotMessage = { role, content: contentText(message.content) }
  if (message.role === 'developer') snapshot.name = message.name ?? 'developer'
  else if (message.name !== undefined) snapshot.name = message.name
  if (message.toolCallId !== undefined) snapshot.toolCallId = message.toolCallId
  if (toolCalls !== undefined) snapshot.toolCalls = toolCalls
  return snapshot
}

function toTool(tool: ToolSchemaLike): SnapshotTool {
  if (!isJsonValue(tool.parameters)) throw new ContractError(`tool ${tool.name} parameters must be JSON`)
  return { name: tool.name, description: tool.description, parameters: tool.parameters }
}

export interface CapturedRequestBody {
  sessionId: string
  model: {
    provider: string
    model: string
    reasoningEffort?: string
    temperature?: number
    maxTokens?: number
    stop?: readonly string[]
  }
  systemPrompt: string
  messages: SnapshotMessage[]
  tools: SnapshotTool[]
}

/** Read a frozen `GenerateOptions` without writing to it. System messages move into `systemPrompt`. */
export function readGenerateOptions(options: GenerateOptionsLike): CapturedRequestBody {
  const systemParts: string[] = []
  if (options.system !== undefined && options.system.length > 0) systemParts.push(options.system)
  const messages: SnapshotMessage[] = []
  for (const message of options.messages) {
    if (message.role === 'system') {
      const text = contentText(message.content)
      if (text.length > 0) systemParts.push(text)
      continue
    }
    messages.push(toMessage(message))
  }
  const model = {
    provider: options.provider,
    model: options.model,
    ...options.reasoningEffort === undefined ? {} : { reasoningEffort: options.reasoningEffort },
    ...options.temperature === undefined ? {} : { temperature: options.temperature },
    ...options.maxTokens === undefined ? {} : { maxTokens: options.maxTokens },
    ...options.stop === undefined ? {} : { stop: [...options.stop] },
  }
  return {
    sessionId: options.sessionId ?? 'unscoped',
    model,
    systemPrompt: systemParts.join('\n'),
    messages,
    tools: (options.tools ?? []).map(toTool),
  }
}
