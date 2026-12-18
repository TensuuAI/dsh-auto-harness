import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'
import { SNAPSHOT_TIMING_NOTE, type DetectionReport } from './types.ts'

const SESSION_ID = /^harness-(inspector|probe)-[A-Za-z0-9-]+$/
const LOG_NAME = /^session(?:\.v(\d+))?\.jsonl(?:\.zstd)?$/
const MAX_COMPRESSED = 8_000_000
const MAX_TEXT = 12_000
const MAX_MESSAGES = 24

export interface TranscriptMessage {
  role: 'user' | 'assistant'
  text: string
}

export interface SessionTranscript {
  sessionId: string
  kind: 'inspector' | 'probe'
  origin?: string
  parentSession?: string
  unavailable?: boolean
  messages: TranscriptMessage[]
}

interface LogEvent {
  type?: unknown
  seq?: unknown
  origin?: unknown
  parentSession?: unknown
  data?: unknown
}

/** One round, plus the inspector and probe-branch conversations that produced it. */
export function roundDocument(
  report: DetectionReport,
  read: (sessionId: string) => SessionTranscript | undefined,
): {
  format: 'dsh-auto-harness-round-v1'
  checkpointSeq?: number
  checkpointCut?: { kind: 'exact', atSeq: number }
  snapshotTimingNote?: string
  promptVersion?: string
  probePrompt?: string
  reportPrompt?: string
  branchInput?: DetectionReport['branchInput']
  report: DetectionReport
  inspector: SessionTranscript
  probes: SessionTranscript[]
} {
  const inspectorId = typeof report.inspectorSessionId === 'string' ? report.inspectorSessionId : ''
  const inspector = inspectorId.length > 0
    ? read(inspectorId) ?? missing(inspectorId, 'inspector')
    : missing('', 'inspector')
  const probes = (report.probeSessionIds ?? []).map((sessionId) => read(sessionId) ?? missing(sessionId, 'probe'))
  const prompts = report.prompts
  return {
    format: 'dsh-auto-harness-round-v1',
    ...report.checkpointSeq === undefined ? {} : {
      checkpointSeq: report.checkpointSeq,
      snapshotTimingNote: report.snapshotTimingNote ?? SNAPSHOT_TIMING_NOTE,
    },
    ...report.checkpointCut === undefined ? {} : { checkpointCut: report.checkpointCut },
    ...prompts === undefined ? {} : {
      promptVersion: prompts.version,
      probePrompt: prompts.probe,
      reportPrompt: prompts.report,
    },
    ...report.branchInput === undefined ? {} : { branchInput: report.branchInput },
    report,
    inspector,
    probes,
  }
}

export function readSessionTranscript(home: string, sessionId: string): SessionTranscript | undefined {
  if (!SESSION_ID.test(sessionId)) return undefined
  const file = findSessionLog(home, sessionId)
  if (file === undefined) return undefined
  let bytes: Buffer
  try {
    if (statSync(file).size > MAX_COMPRESSED) return missing(sessionId, kindOf(sessionId))
    bytes = readFileSync(file)
  } catch {
    return undefined
  }
  return transcriptFromLog(sessionId, file.endsWith('.zstd') ? zstdDecompressSync(bytes) : bytes)
}

export function transcriptFromLog(sessionId: string, decoded: Buffer): SessionTranscript {
  const events = decoded.toString('utf8').split('\n').flatMap((line) => {
    if (line.trim().length === 0) return []
    try {
      return [JSON.parse(line) as LogEvent]
    } catch {
      return []
    }
  })
  let cut = -1
  let origin: string | undefined
  let parentSession: string | undefined
  for (const event of events) {
    if (event.type === 'session/end-seed' && typeof event.seq === 'number') cut = Math.max(cut, event.seq)
    if (event.type === 'session') {
      if (typeof event.origin === 'string') origin = event.origin
      if (typeof event.parentSession === 'string') parentSession = event.parentSession
    }
  }
  const messages: TranscriptMessage[] = []
  for (const event of events) {
    if (typeof event.seq === 'number' && event.seq <= cut) continue
    const message = messageOf(event)
    if (message === undefined) continue
    messages.push(message)
    if (messages.length >= MAX_MESSAGES) break
  }
  return {
    sessionId,
    kind: kindOf(sessionId),
    ...origin === undefined ? {} : { origin },
    ...parentSession === undefined ? {} : { parentSession },
    messages,
  }
}

function findSessionLog(home: string, sessionId: string): string | undefined {
  const root = join(home, 'sessions')
  let projects: string[]
  try {
    projects = readdirSync(root)
  } catch {
    return undefined
  }
  for (const project of projects) {
    if (project === '.' || project === '..' || project.includes('/') || project.includes('\\')) continue
    const dir = join(root, project, sessionId)
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      continue
    }
    let best: { version: number, name: string } | undefined
    for (const name of names) {
      const match = LOG_NAME.exec(name)
      if (match === null) continue
      const version = match[1] === undefined ? 0 : Number(match[1])
      if (best === undefined || version > best.version) best = { version, name }
    }
    if (best !== undefined) return join(dir, best.name)
  }
  return undefined
}

function messageOf(event: LogEvent): TranscriptMessage | undefined {
  if (event.type !== 'user/message' && event.type !== 'assistant/message') return undefined
  if (typeof event.data !== 'object' || event.data === null) return undefined
  const data = event.data as { role?: unknown, content?: unknown, message?: { role?: unknown, content?: unknown } }
  const text = textBlocks(data.content ?? data.message?.content)
  if (text.length === 0) return undefined
  const role = event.type === 'assistant/message' || data.role === 'assistant' || data.message?.role === 'assistant'
    ? 'assistant'
    : 'user'
  return { role, text: text.slice(0, MAX_TEXT) }
}

function textBlocks(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (typeof block !== 'object' || block === null) continue
    const row = block as { type?: unknown, text?: unknown }
    if (row.type === 'text' && typeof row.text === 'string') parts.push(row.text)
  }
  return parts.join('\n').trim()
}

function kindOf(sessionId: string): 'inspector' | 'probe' {
  return sessionId.startsWith('harness-probe-') ? 'probe' : 'inspector'
}

function missing(sessionId: string, kind: 'inspector' | 'probe'): SessionTranscript {
  return { sessionId, kind, unavailable: true, messages: [] }
}
