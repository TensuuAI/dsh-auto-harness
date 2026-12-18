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

/** Where an estimated dollar figure came from. `unknown` means no price was applied. */
export type PricingSource = 'model-info' | 'published-fallback' | 'mixed' | 'unknown'

export interface DetectionMetrics {
  /** Cache-read share of the branch calls. Null when those calls reported no usage. */
  branchCacheHitRate: number | null
  inputTokens: number
  cacheReadTokens: number
  outputTokens: number
  /**
   * Non-cached input, cache writes, and output. Cache reads are not included.
   * The extra-usage cap compares the sum of this field with the conversation length.
   */
  extraTokens: number
  /**
   * This check's `extraTokens` divided by the conversation length (`prefixBytes / 4`, at least 1).
   * Same length as `contextTokens` on the report. Null when that length was not passed in.
   * This is not a dollar share and not the session spend ledger.
   */
  extraUncachedTokenRatio?: number | null
  /** List-price estimate of this check, including cache reads. Null when the price is unknown. */
  estimatedCostUsd: number | null
  /**
   * Estimated dollar cost of this check divided by (conversation length × input USD/token).
   * Conversation length matches `extraUncachedTokenRatio`. Null when the price or length is unknown.
   */
  estimatedCostRatio?: number | null
  /** `unknown` when model info had no price and the route is not the published Flash list. */
  pricingSource?: PricingSource
  /** `provider/model` the estimate was priced against, when one route was used. */
  pricingRoute?: string
  /** Input USD per token used for `estimatedCostRatio`. Absent when the price is unknown. */
  pricingInputUsdPerToken?: number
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
  /** Probe question style used for this check. Older rows may omit it. */
  probeTemplate?: ProbeTemplateId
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
  /** The fork cut used for every probe in this round. `atSeq` is `checkpointSeq`. */
  checkpointCut?: { kind: 'exact', atSeq: number }
  /** Why probe start times in this round can differ. */
  snapshotTimingNote?: string
  /**
   * The probe-question prompt and the report prompt sent on this run.
   * This is the text that was asked, not a later reading of the settings.
   */
  prompts?: {
    version: string
    probe: string
    report: string
  }
  /**
   * System prompt and tools of the probe fork versus the parent at the frozen checkpoint.
   * `inputEqual` stays false: a native fork is not treated as the same effective input.
   */
  branchInput?: {
    systemPromptMatch: boolean
    toolsMatch: boolean
    inputEqual: false
    differences: { path: 'systemPrompt' | 'tools', detail: string }[]
    checkpointSeq?: number
  }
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
