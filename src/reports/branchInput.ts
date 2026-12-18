import { isJsonValue } from '../contracts/json.ts'
import type { SnapshotTool } from '../contracts/snapshot.ts'
import { canonicalJson } from '../snapshot/canonical.ts'

export type BranchInputPath = 'systemPrompt' | 'tools'

export interface BranchInputSide {
  systemPrompt: string
  tools: readonly SnapshotTool[]
}

export interface BranchInputDifference {
  path: BranchInputPath
  detail: string
}

/**
 * Comparison of the probe branch with the parent at the frozen checkpoint.
 * A native fork is not the parent's effective input, so `inputEqual` stays false
 * even when the system prompt and tools match.
 */
export interface BranchInputComparison {
  systemPromptMatch: boolean
  toolsMatch: boolean
  inputEqual: false
  differences: BranchInputDifference[]
  checkpointSeq?: number
}

const DETAIL_LIMIT = 480

/** Compare the parent's system prompt and tool schemas with the probe branch. */
export function compareBranchInput(
  parent: BranchInputSide,
  branch: BranchInputSide,
  checkpointSeq?: number,
): BranchInputComparison {
  const differences: BranchInputDifference[] = []
  const systemPromptMatch = parent.systemPrompt === branch.systemPrompt
  if (!systemPromptMatch) {
    differences.push({
      path: 'systemPrompt',
      detail: clip(`parent ${encodeText(parent.systemPrompt)} vs branch ${encodeText(branch.systemPrompt)}`),
    })
  }
  const parentTools = encodeTools(parent.tools)
  const branchTools = encodeTools(branch.tools)
  const toolsMatch = parentTools === branchTools
  if (!toolsMatch) {
    differences.push({
      path: 'tools',
      detail: clip(`parent ${parentTools} vs branch ${branchTools}`),
    })
  }
  return {
    systemPromptMatch,
    toolsMatch,
    inputEqual: false,
    differences,
    ...checkpointSeq === undefined ? {} : { checkpointSeq },
  }
}

/** Read system text and active tools from a forked probe session when the host exposes them. */
export function readBranchInputFromSession(session: {
  deriveMessages?: () => readonly { role?: string, content?: unknown }[]
  toolHistory?: () => { tools?: readonly { name?: string, description?: string, parameters?: unknown }[] }
} | undefined): BranchInputSide | undefined {
  if (session === undefined) return undefined
  const systemPrompt = systemText(session.deriveMessages?.() ?? [])
  let tools: SnapshotTool[] = []
  try {
    const history = typeof session.toolHistory === 'function' ? session.toolHistory() : undefined
    tools = toolsFrom(history?.tools ?? [])
  } catch {
    tools = []
  }
  return { systemPrompt, tools }
}

function systemText(messages: readonly { role?: string, content?: unknown }[]): string {
  const parts: string[] = []
  for (const message of messages) {
    if (message.role !== 'system') continue
    const text = contentText(message.content).trim()
    if (text.length > 0) parts.push(text)
  }
  return parts.join('\n')
}

function contentText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (typeof block !== 'object' || block === null) continue
    const row = block as { type?: unknown, text?: unknown }
    if (row.type === 'text' && typeof row.text === 'string') parts.push(row.text)
  }
  return parts.join('\n')
}

function toolsFrom(rows: readonly { name?: string, description?: string, parameters?: unknown }[]): SnapshotTool[] {
  const tools: SnapshotTool[] = []
  for (const row of rows) {
    if (typeof row.name !== 'string' || row.name.length === 0) continue
    if (typeof row.description !== 'string') continue
    if (!isJsonValue(row.parameters)) continue
    tools.push({
      name: row.name,
      description: row.description,
      parameters: row.parameters,
    })
  }
  return tools
}

function encodeTools(tools: readonly SnapshotTool[]): string {
  return canonicalJson(tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  })))
}

function encodeText(value: string): string {
  return JSON.stringify(value.length > 160 ? `${value.slice(0, 160)}…` : value)
}

function clip(value: string): string {
  return value.length > DETAIL_LIMIT ? `${value.slice(0, DETAIL_LIMIT)}…` : value
}
