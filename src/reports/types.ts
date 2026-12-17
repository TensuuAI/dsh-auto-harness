import { DEFAULT_TOKEN_NODES } from './nodes.ts'

/**
 * Every probe in one check is cut at the same saved point. Each probe is
 * started from the live log, so a probe can begin a short time after the
 * check starts. That difference is expected.
 */
export const SNAPSHOT_TIMING_NOTE = 'Every probe in this check is cut at the same saved point in the main conversation. Each probe is started from the live log, so a probe can begin a short time after the check starts. That difference is expected.'

/** One context-detection report. Probe text comes from the inspector session, not a fixed question bank. */
export interface DetectionQa {
  question: string
  branchAnswer: string
  ruleBasis: string
  /** When this probe's answer conversation started. */
  startedAt?: string
  /** Milliseconds from the check start to this probe's start. */
  startOffsetMs?: number
  /** Events the probe fork inherited from the frozen checkpoint. */
  inheritedEventCount?: number
}

export interface DetectionFinding {
  title: string
  detail: string
}

export interface DetectionMetrics {
  /** Cache-read share of the branch calls. Null when those calls reported no usage. */
  branchCacheHitRate: number | null
  inputTokens: number
  cacheReadTokens: number
  outputTokens: number
  extraTokens: number
  /** List-price estimate. Not an invoice. */
  estimatedCostUsd: number
  latencyMs: number
}

export interface DetectionExperiment {
  retention: 'research'
  snapshotId: string
  inspectorSessionId: string
  probeSessionIds: string[]
  inspectorModel: string
  inspectorReasoningEffort: string
  probeCount: number
}

export interface DetectionReport {
  reportNumber: string
  sessionId: string
  createdAt: string
  statusLabel: string
  triggerNode: string
  compactionCount: number
  probeCount: number
  qaPairs: DetectionQa[]
  findings: DetectionFinding[]
  summary: string
  recommendation: string
  metrics: DetectionMetrics
  /** How the internal sessions were kept after this check. */
  retention?: 'temporary' | 'debug' | 'research'
  /** False while debug mode still holds the inspector and probe agents. */
  released?: boolean
  inspectorSessionId?: string
  probeSessionIds?: string[]
  modelProvider?: string
  modelName?: string
  reasoningEffort?: string
  contextTokens?: number
  /** Inclusive main-log sequence frozen once when this check started. */
  checkpointSeq?: number
  /** Why probe start times in this round can differ. */
  snapshotTimingNote?: string
  experiment?: DetectionExperiment
}

export type ProbeDifficulty = 'simple' | 'mixed' | 'strict'
export type ProbeTemplateId = 'standard' | 'lightweight' | 'strict'

export interface DetectionSettings {
  enabled: boolean
  inspectorModel: string
  /** Empty follows the model's provider default and is omitted from the request. */
  inspectorReasoningEffort: string
  tokenNodes: string
  detectCompaction: boolean
  detectManual: boolean
  smartNodes: boolean
  probeTemplate: ProbeTemplateId
  probeInstructions: string
  probeDifficulty: ProbeDifficulty
  probeCount: number
  smartStrategy: boolean
  reportPrompt: string
  extraCostCap: number
  /** temporary releases internal agents; debug keeps them; research stores the experiment record. */
  retention: 'temporary' | 'debug' | 'research'
  /** When on, reports and status notes older than `cleanupDays` are deleted. */
  cleanupEnabled: boolean
  /** Whole days a report or status note is kept. At least 1. */
  cleanupDays: number
}

export const DEFAULT_DETECTION: DetectionSettings = {
  enabled: true,
  inspectorModel: '',
  inspectorReasoningEffort: '',
  tokenNodes: DEFAULT_TOKEN_NODES,
  detectCompaction: true,
  detectManual: true,
  smartNodes: false,
  probeTemplate: 'standard',
  probeInstructions: '',
  probeDifficulty: 'mixed',
  probeCount: 3,
  smartStrategy: false,
  reportPrompt: '',
  extraCostCap: 0.05,
  retention: 'temporary',
  cleanupEnabled: true,
  cleanupDays: 7,
}
