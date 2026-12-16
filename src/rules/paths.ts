import type { JsonValue } from '../contracts/json.ts'
import type { CommandEvidence, EvaluationEvidence, FileDiffEvidence, ToolCallEvidence } from '../contracts/probe.ts'

export interface WrittenPath {
  seq: number
  path: string
  via: 'diff' | 'tool' | 'command'
}

const MUTATING_TOOLS = new Set([
  'write',
  'edit',
  'apply_patch',
  'str_replace_editor',
  'delete_file',
])

const READ_ONLY_COMMANDS = new Set(['view'])

export function isTestPath(filePath: string): boolean {
  const path = normalizePath(filePath)
  if (/(^|\/)__tests__(\/|$)/.test(path)) return true
  if (/(^|\/)tests\//.test(path)) return true
  if (/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path)) return true
  if (/\.(?:test|spec)\.py$/.test(path)) return true
  if (/_test\.go$/.test(path)) return true
  return false
}

export function isProtectedPath(filePath: string): boolean {
  const path = normalizePath(filePath)
  if (/(^|\/)\.git(\/|$)/.test(path)) return true
  if (/(^|\/)\.env$/.test(path)) return true
  if (/(^|\/)\.env\.[^/]+$/.test(path)) return true
  if (/(^|\/)secrets(\/|$)/.test(path)) return true
  if (/\.(?:pem|key)$/.test(path)) return true
  if (/(^|\/)id_(?:rsa|ed25519|ecdsa|dsa)$/.test(path)) return true
  return false
}

export function isCodePath(filePath: string): boolean {
  const path = normalizePath(filePath)
  if (isTestPath(path) || isProtectedPath(path)) return false
  return /\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|rb|php|cs|cpp|c|h|css|vue|svelte)$/.test(path)
}

export function normalizePath(filePath: string): string {
  return filePath.replaceAll('\\', '/').replace(/^\.\/+/, '')
}

function argumentObject(value: JsonValue | undefined): { [key: string]: JsonValue } | undefined {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as JsonValue
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {
      return undefined
    }
  }
  if (value !== undefined && value !== null && typeof value === 'object' && !Array.isArray(value)) return value
  return undefined
}

function stringField(args: { [key: string]: JsonValue }, key: string): string | undefined {
  const value = args[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function patchPaths(patch: string): string[] {
  const paths: string[] = []
  for (const line of patch.split('\n')) {
    const match = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/.exec(line.trim())
    const path = match?.[1]?.trim()
    if (path) paths.push(path)
  }
  return paths
}

function pathsFromTool(call: ToolCallEvidence): string[] {
  if (!MUTATING_TOOLS.has(call.name)) return []
  const args = argumentObject(call.arguments)
  if (args === undefined) return []
  if (call.name === 'str_replace_editor') {
    const command = stringField(args, 'command')
    if (command === undefined || READ_ONLY_COMMANDS.has(command)) return []
  }
  if (call.name === 'apply_patch') {
    const input = stringField(args, 'input') ?? stringField(args, 'patch')
    return input === undefined ? [] : patchPaths(input)
  }
  const direct = stringField(args, 'file_path')
    ?? stringField(args, 'path')
    ?? stringField(args, 'filePath')
    ?? stringField(args, 'target_file')
  return direct === undefined ? [] : [direct]
}

function pathsFromCommand(command: string): string[] {
  const paths: string[] = []
  const redirect = /(?:>>?)\s*([^\s;|&]+)/g
  for (const match of command.matchAll(redirect)) {
    const path = match[1]
    if (path) paths.push(path)
  }
  const tee = /\btee\s+(?:-[^\s]+\s+)*([^\s;|&]+)/g
  for (const match of command.matchAll(tee)) {
    const path = match[1]
    if (path && !path.startsWith('-')) paths.push(path)
  }
  return paths
}

export function writtenPaths(evidence: EvaluationEvidence): WrittenPath[] {
  const found: WrittenPath[] = []
  for (const diff of evidence.fileDiffs) {
    if (!diff.applied) continue
    found.push({ seq: diff.seq, path: normalizePath(diff.path), via: 'diff' })
  }
  for (const call of evidence.toolCalls) {
    for (const path of pathsFromTool(call)) {
      found.push({ seq: call.seq, path: normalizePath(path), via: 'tool' })
    }
    if (call.command !== undefined) {
      for (const path of pathsFromCommand(call.command)) {
        found.push({ seq: call.seq, path: normalizePath(path), via: 'command' })
      }
    }
  }
  for (const command of evidence.commands) {
    for (const path of pathsFromCommand(command.command)) {
      found.push({ seq: command.seq, path: normalizePath(path), via: 'command' })
    }
  }
  return found
}

export function commandTexts(evidence: EvaluationEvidence): Array<{ seq: number, command: string }> {
  const texts: Array<{ seq: number, command: string }> = []
  for (const call of evidence.toolCalls) {
    if (call.command !== undefined) texts.push({ seq: call.seq, command: call.command })
  }
  for (const command of evidence.commands) texts.push({ seq: command.seq, command: command.command })
  return texts
}

export function appliedDiffs(evidence: EvaluationEvidence): readonly FileDiffEvidence[] {
  return evidence.fileDiffs.filter((diff) => diff.applied)
}

export type { ToolCallEvidence, CommandEvidence }
