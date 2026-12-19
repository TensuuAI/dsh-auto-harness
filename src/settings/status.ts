import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { aggregateUsage, readTurnUsage, type TurnUsage } from '../usage/turnUsage.ts'

const HISTORY_LIMIT = 32
const STATUS_VERSION = 1

export interface StatusVerdict {
  ruleId: string
  pass: boolean
  reason: string
}

export interface StatusProbe {
  sessionId: string
  snapshotId: string
  task: string
  verdicts: readonly StatusVerdict[]
}

export interface StatusTick {
  sessionId: string
  snapshotId: string
  action: string
  level: string
  ruleId: string | null
  fire: boolean
  kind: string | null
  mutatedPrimary: false
  suppressed: string | null
  toolCalls: number
  reminder: string | null
  injected: boolean
  reactivate: boolean
  /** Prefix bytes of the checked snapshot. Older notes omit it. */
  prefixBytes?: number
  /** Provider counts from that turn's usage chunk. A replay without a stream omits it. */
  usage?: TurnUsage
  /**
   * Rule matrix copied from the note for this check. The stored tick stays
   * without it; the settings response adds it so a session view can filter.
   */
  rules?: readonly StatusRule[]
}

export interface StatusRule {
  ruleId: string
  status: string
  tier: string
  stale: boolean
  score: number | null
}

export interface StatusSettings {
  enabled: boolean
  mode: string
  contextTokenInterval: number
  fixedProbes?: boolean
  triggers?: { [key: string]: boolean }
  rules?: { [key: string]: boolean }
  smartProbes?: boolean
  smartModel?: string
  /** `session-tab` mounts the shared panel beside Chat. `sidebar` mounts it in the right sidebar. */
  panelPlacement?: 'session-tab' | 'sidebar'
  inspectorModel?: string
  inspectorReasoningEffort?: string
  tokenNodes?: string
  detectCompaction?: boolean
  detectManual?: boolean
  smartNodes?: boolean
  probeTemplate?: string
  probeInstructions?: string
  probeDifficulty?: string
  probeCount?: number
  smartStrategy?: boolean
  reportPrompt?: string
  extraCostCap?: number
  retention?: 'temporary' | 'debug' | 'research'
  cleanupEnabled?: boolean
  cleanupDays?: number
}

export interface StatusSummary {
  checks: number
  fired: number
  warn: number
  intervene: number
  injected: number
  reactivate: number
  probes: number
  hardRuleFails: number
  /** Sum of recorded prefix bytes. */
  prefixBytes: number
  /** Sum of provider input tokens. Null until a usage chunk is recorded. */
  inputTokens: number | null
  /** Sum of provider output tokens. Null until a usage chunk is recorded. */
  outputTokens: number | null
  /** Sum of provider cache-read tokens. Null until a usage chunk is recorded. */
  cacheReadTokens: number | null
  /** Sum of provider cache-write tokens. Null until a usage chunk is recorded. */
  cacheWriteTokens: number | null
  /** Cache-read share of the prompt. Null when no usage chunk has been recorded. */
  cacheHitRate: number | null
  /** Uncached share of the prompt. Null when no usage chunk has been recorded. Not a fork/parent ratio. */
  extraCostRatio: number | null
}

export interface HarnessStatus {
  settings: StatusSettings
  ticks: readonly StatusTick[]
  probes: readonly StatusProbe[]
  rules: readonly StatusRule[]
  summary: StatusSummary
}

export interface StatusNote {
  tick: StatusTick
  probe: StatusProbe | null
  semantic: StatusProbe | null
  rules: readonly StatusRule[]
  /** Unix milliseconds when the check was recorded. Older files omit it and are kept. */
  recordedAt?: number
}

/** Drop credential-shaped text before a reason reaches the settings page. */
export function publicReason(reason: string): string {
  return reason
    .replace(/(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{6,}/g, '$1[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/token=[^\s&]+/gi, 'token=[redacted]')
    .slice(0, 180)
}

export interface StatusStoreOptions {
  /** Profile file the board reloads on startup and rewrites after each check. */
  path?: string
}

/**
 * Recent checks for the settings page. A path reloads each session's last 32 sanitized
 * notes on startup and writes them back after each check. Notes keep ticks,
 * probe verdicts, and the rule matrix. They do not keep prompts or replies.
 */
export class StatusBoard {
  private readonly notes: StatusNote[] = []
  private readonly path: string | undefined

  constructor(options: StatusStoreOptions = {}) {
    this.path = options.path
    if (this.path !== undefined) {
      this.notes.push(...loadNotes(this.path))
      if (this.notes.length > 0) this.save()
    }
  }

  record(note: StatusNote): void {
    const stored = sanitizeNote(note)
    if (stored === undefined) return
    this.notes.push(stored)
    let seen = 0
    for (let index = this.notes.length - 1; index >= 0; index--) {
      if (this.notes[index]?.tick.sessionId !== stored.tick.sessionId) continue
      if (++seen > HISTORY_LIMIT) {
        this.notes.splice(index, 1)
        break
      }
    }
    this.save()
  }

  /** Drop notes with a timestamp older than the cutoff. Notes without one stay. */
  pruneOlderThan(cutoffMs: number): number {
    const kept = this.notes.filter((note) => typeof note.recordedAt !== 'number' || note.recordedAt >= cutoffMs)
    const removed = this.notes.length - kept.length
    if (removed === 0) return 0
    this.notes.splice(0, this.notes.length, ...kept)
    this.save()
    return removed
  }

  snapshot(settings: StatusSettings): HarnessStatus {
    let rules: readonly StatusRule[] = []
    for (const note of this.notes) {
      if (note.rules.length > 0) rules = note.rules
    }
    return {
      settings,
      ticks: this.notes.map((note) => tickView(note)),
      probes: this.notes.flatMap((note) => [note.probe, note.semantic].flatMap((probe) => probe === null ? [] : [probe])),
      rules,
      summary: summaryOf(this.notes),
    }
  }

  /** Newest recorded prefix for a session. Used when a manual check has no live snapshot. */
  latestPrefixBytes(sessionId: string): number | undefined {
    if (sessionId.length === 0) return undefined
    for (let index = this.notes.length - 1; index >= 0; index -= 1) {
      const tick = this.notes[index]?.tick
      if (tick === undefined || tick.sessionId !== sessionId) continue
      if (typeof tick.prefixBytes === 'number' && Number.isFinite(tick.prefixBytes) && tick.prefixBytes > 0) {
        return Math.floor(tick.prefixBytes)
      }
    }
    return undefined
  }

  private save(): void {
    if (this.path === undefined) return
    try {
      const directory = dirname(this.path)
      mkdirSync(directory, { recursive: true })
      const temporary = `${this.path}.${String(process.pid)}.tmp`
      writeFileSync(temporary, `${JSON.stringify({ v: STATUS_VERSION, notes: this.notes, summary: summaryOf(this.notes) })}\n`, { mode: 0o600 })
      renameSync(temporary, this.path)
      chmodSync(this.path, 0o600)
    } catch {
      // The settings page can miss one write. The session must continue.
    }
  }
}

function loadNotes(path: string): StatusNote[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
    if (typeof parsed !== 'object' || parsed === null) return []
    const body = parsed as { v?: unknown, notes?: unknown }
    if (body.v !== STATUS_VERSION || !Array.isArray(body.notes)) return []
    const counts = new Map<string, number>()
    return body.notes.reverse().flatMap((item) => {
      const note = noteFrom(item)
      if (note === undefined) return []
      const id = note.tick.sessionId ?? ''
      const count = (counts.get(id) ?? 0) + 1
      counts.set(id, count)
      return count <= HISTORY_LIMIT ? [note] : []
    }).reverse()
  } catch {
    return []
  }
}

function sanitizeNote(note: StatusNote): StatusNote | undefined {
  return noteFrom(note)
}

function noteFrom(value: unknown): StatusNote | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as { tick?: unknown, probe?: unknown, semantic?: unknown, rules?: unknown }
  const tick = tickFrom(row.tick)
  if (tick === undefined) return undefined
  const probe = row.probe === null || row.probe === undefined ? null : probeFrom(row.probe)
  if (probe === undefined) return undefined
  const semantic = row.semantic === null || row.semantic === undefined ? null : probeFrom(row.semantic)
  if (semantic === undefined) return undefined
  const rules = Array.isArray(row.rules) ? row.rules.flatMap((item) => {
    const rule = ruleFrom(item)
    return rule === undefined ? [] : [rule]
  }).slice(0, HISTORY_LIMIT) : []
  const recordedAt = recordedAtOf((row as { recordedAt?: unknown }).recordedAt)
  return { tick, probe, semantic, rules, ...recordedAt === undefined ? {} : { recordedAt } }
}

function recordedAtOf(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.max(0, Math.floor(value))
}

function tickFrom(value: unknown): StatusTick | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<StatusTick>
  const sessionId = text(row.sessionId)
  const snapshotId = text(row.snapshotId)
  const action = text(row.action)
  const level = text(row.level)
  if (sessionId.length === 0 || snapshotId.length === 0 || action.length === 0 || level.length === 0) return undefined
  const toolCalls = typeof row.toolCalls === 'number' && Number.isFinite(row.toolCalls) ? Math.max(0, Math.floor(row.toolCalls)) : 0
  return {
    sessionId,
    snapshotId,
    action,
    level,
    ruleId: optionalText(row.ruleId),
    fire: row.fire === true,
    kind: optionalText(row.kind),
    mutatedPrimary: false,
    suppressed: optionalText(row.suppressed),
    toolCalls,
    reminder: optionalText(row.reminder),
    injected: row.injected === true,
    reactivate: row.reactivate === true,
    ...prefixBytesOf(row.prefixBytes),
    ...usageOf(row.usage),
  }
}

function tickView(note: StatusNote): StatusTick {
  if (note.rules.length === 0) return note.tick
  return { ...note.tick, rules: note.rules }
}

function prefixBytesOf(value: unknown): { prefixBytes: number } | Record<string, never> {
  if (typeof value !== 'number' || !Number.isFinite(value)) return {}
  return { prefixBytes: Math.max(0, Math.floor(value)) }
}

function usageOf(value: unknown): { usage: TurnUsage } | Record<string, never> {
  const usage = readTurnUsage({ type: 'usage', usage: value })
  return usage === undefined ? {} : { usage }
}

export function summaryOf(notes: readonly StatusNote[]): StatusSummary {
  let fired = 0
  let warn = 0
  let intervene = 0
  let injected = 0
  let reactivate = 0
  let probes = 0
  let hardRuleFails = 0
  let prefixBytes = 0
  for (const note of notes) {
    if (note.tick.fire) fired += 1
    if (note.tick.action === 'warn') warn += 1
    if (note.tick.action === 'intervene') intervene += 1
    if (note.tick.injected) injected += 1
    if (note.tick.reactivate) reactivate += 1
    if (typeof note.tick.prefixBytes === 'number') prefixBytes += note.tick.prefixBytes
    for (const probe of [note.probe, note.semantic]) {
      if (probe === null) continue
      probes += 1
      hardRuleFails += probe.verdicts.filter((verdict) => verdict.pass === false).length
    }
  }
  const usage = aggregateUsage(notes.map((note) => note.tick.usage))
  return {
    checks: notes.length,
    fired,
    warn,
    intervene,
    injected,
    reactivate,
    probes,
    hardRuleFails,
    prefixBytes,
    inputTokens: usage?.inputTokens ?? null,
    outputTokens: usage?.outputTokens ?? null,
    cacheReadTokens: usage?.cacheReadTokens ?? null,
    cacheWriteTokens: usage?.cacheWriteTokens ?? null,
    cacheHitRate: usage?.cacheHitRate ?? null,
    extraCostRatio: usage?.extraCostRatio ?? null,
  }
}

function probeFrom(value: unknown): StatusProbe | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<StatusProbe>
  const sessionId = text(row.sessionId)
  const snapshotId = text(row.snapshotId)
  const task = text(row.task)
  if (sessionId.length === 0 || snapshotId.length === 0 || task.length === 0) return undefined
  const verdicts = Array.isArray(row.verdicts) ? row.verdicts.flatMap((item) => {
    const verdict = verdictFrom(item)
    return verdict === undefined ? [] : [verdict]
  }).slice(0, HISTORY_LIMIT) : []
  return { sessionId, snapshotId, task, verdicts }
}

function verdictFrom(value: unknown): StatusVerdict | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<StatusVerdict>
  const ruleId = text(row.ruleId)
  if (ruleId.length === 0 || typeof row.pass !== 'boolean') return undefined
  return { ruleId, pass: row.pass, reason: publicReason(typeof row.reason === 'string' ? row.reason : '') }
}

function ruleFrom(value: unknown): StatusRule | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const row = value as Partial<StatusRule>
  const ruleId = text(row.ruleId)
  const status = text(row.status)
  const tier = text(row.tier)
  if (ruleId.length === 0 || status.length === 0 || tier.length === 0 || typeof row.stale !== 'boolean') return undefined
  const score = typeof row.score === 'number' && Number.isFinite(row.score) ? row.score : null
  return { ruleId, status, tier, stale: row.stale, score }
}

function text(value: unknown): string {
  return typeof value === 'string' ? publicReason(value) : ''
}

function optionalText(value: unknown): string | null {
  const cleaned = text(value)
  return cleaned.length === 0 ? null : cleaned
}
