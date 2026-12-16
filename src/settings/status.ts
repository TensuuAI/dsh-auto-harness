const HISTORY_LIMIT = 32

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
}

export interface HarnessStatus {
  settings: StatusSettings
  ticks: readonly StatusTick[]
  probes: readonly StatusProbe[]
  rules: readonly StatusRule[]
}

export interface StatusNote {
  tick: StatusTick
  probe: StatusProbe | null
  rules: readonly StatusRule[]
}

/** Drop credential-shaped text before a reason reaches the settings page. */
export function publicReason(reason: string): string {
  return reason
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/token=[^\s&]+/gi, 'token=[redacted]')
    .slice(0, 180)
}

/**
 * In-memory status for the settings page. It keeps recent ticks, fired probes,
 * and the latest rule matrix. It does not store prompts or replies.
 */
export class StatusBoard {
  private readonly notes: StatusNote[] = []

  record(note: StatusNote): void {
    this.notes.push({
      tick: note.tick,
      probe: note.probe === null ? null : {
        ...note.probe,
        verdicts: note.probe.verdicts.map((verdict) => ({ ...verdict, reason: publicReason(verdict.reason) })),
      },
      rules: note.rules.map((rule) => ({ ...rule })),
    })
    if (this.notes.length > HISTORY_LIMIT) this.notes.shift()
  }

  snapshot(settings: StatusSettings): HarnessStatus {
    const latest = this.notes.at(-1)
    return {
      settings,
      ticks: this.notes.map((note) => note.tick),
      probes: this.notes.flatMap((note) => note.probe === null ? [] : [note.probe]),
      rules: latest?.rules ?? [],
    }
  }
}
