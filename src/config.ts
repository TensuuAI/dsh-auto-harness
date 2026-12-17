import { ContractError } from './contracts/json.ts'
import type { FixedProbePolicy } from './settings/fixedProbes.ts'
import {
  resolveTemplate,
  type CustomTemplateText,
  type PromptTemplate,
  type TemplateId,
} from './templates/index.ts'

export const RUNNING_MODES = ['observe', 'assist', 'guard'] as const

export type RunningMode = (typeof RUNNING_MODES)[number]

export const INTERVENTION_LEVELS = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'] as const

export type InterventionLevel = (typeof INTERVENTION_LEVELS)[number]

/**
 * Cold-start context interval from V0.2. It is an experiment parameter,
 * not a measured sweet spot.
 */
export const DEFAULT_CONTEXT_TOKEN_INTERVAL = 65536

const MODE_CEILING: { [mode in RunningMode]: InterventionLevel } = {
  observe: 'L1',
  assist: 'L3',
  guard: 'L5',
}

export interface InspectorModelConfig {
  provider: string
  model: string
  reasoningEffort?: string
  maxTokens?: number
}

export interface InitialDetectionPolicy {
  /** Effective-context growth between checks. Distinct from cumulative tokens and post-compaction growth. */
  contextTokenInterval: number
  compaction: boolean
  random: boolean
}

export interface CostBudget {
  maxExtraCostRatio?: number
  maxInspectorCalls?: number
}

export interface TelemetryConfig {
  local: boolean
  exportExperiments: boolean
}

export interface HarnessConfig {
  enabled: boolean
  inspectorModel: InspectorModelConfig
  promptTemplate: TemplateId
  template: PromptTemplate
  customTemplate?: CustomTemplateText
  runningMode: RunningMode
  initialDetectionPolicy: InitialDetectionPolicy
  adaptiveLearning: boolean
  /** Starting knob for random checks. Not a measured optimum. */
  explorationRatio: number
  costBudget: CostBudget
  maxConcurrency: number
  interventionPolicy: { maxLevel: InterventionLevel }
  telemetry: TelemetryConfig
  /**
   * Present on the settings surface. Omitted configs keep the original
   * scheduler: no every-turn or tool-call trigger, and adaptive learning
   * still decides risk-adaptive.
   */
  fixedProbes?: FixedProbePolicy
}

export interface HarnessConfigInput {
  enabled?: boolean
  inspectorModel?: {
    provider?: string
    model?: string
    reasoningEffort?: string
    maxTokens?: number
  }
  promptTemplate?: TemplateId
  customTemplate?: CustomTemplateText
  runningMode?: RunningMode
  initialDetectionPolicy?: {
    contextTokenInterval?: number
    compaction?: boolean
    random?: boolean
  }
  adaptiveLearning?: boolean
  explorationRatio?: number
  costBudget?: {
    maxExtraCostRatio?: number
    maxInspectorCalls?: number
  }
  maxConcurrency?: number
  interventionPolicy?: { maxLevel?: InterventionLevel }
  telemetry?: {
    local?: boolean
    exportExperiments?: boolean
  }
  fixedProbes?: FixedProbePolicy
}

function oneOf<T extends string>(value: string, allowed: readonly T[], label: string): T {
  if ((allowed as readonly string[]).includes(value)) return value as T
  throw new ContractError(`${label} must be one of ${allowed.join(', ')}`)
}

function positive(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new ContractError(`${label} must be a positive integer`)
  return value
}

function unitInterval(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new ContractError(`${label} must be between 0 and 1`)
  }
  return value
}

function levelRank(level: InterventionLevel): number {
  return INTERVENTION_LEVELS.indexOf(level)
}

export function resolveHarnessConfig(input: HarnessConfigInput = {}): HarnessConfig {
  const enabled = input.enabled ?? false
  const runningMode = oneOf(input.runningMode ?? 'observe', RUNNING_MODES, 'runningMode')
  const promptTemplate = oneOf(input.promptTemplate ?? 'standard', [
    'standard',
    'lightweight',
    'strict',
    'workflow',
    'research',
    'custom',
  ] as const, 'promptTemplate')
  const template = resolveTemplate(promptTemplate, input.customTemplate)
  const provider = input.inspectorModel?.provider ?? ''
  const model = input.inspectorModel?.model ?? ''
  if (enabled && (provider.trim().length === 0 || model.trim().length === 0)) {
    throw new ContractError('enabled inspector requires inspectorModel.provider and inspectorModel.model')
  }
  const inspectorModel: InspectorModelConfig = { provider, model }
  if (input.inspectorModel?.reasoningEffort !== undefined) {
    if (input.inspectorModel.reasoningEffort.trim().length === 0) {
      throw new ContractError('inspectorModel.reasoningEffort must be non-empty')
    }
    inspectorModel.reasoningEffort = input.inspectorModel.reasoningEffort
  }
  if (input.inspectorModel?.maxTokens !== undefined) {
    inspectorModel.maxTokens = positive(input.inspectorModel.maxTokens, 'inspectorModel.maxTokens')
  }
  const maxLevel = oneOf(
    input.interventionPolicy?.maxLevel ?? 'L1',
    INTERVENTION_LEVELS,
    'interventionPolicy.maxLevel',
  )
  if (levelRank(maxLevel) > levelRank(MODE_CEILING[runningMode])) {
    throw new ContractError(`${runningMode} mode allows intervention up to ${MODE_CEILING[runningMode]}`)
  }
  const costBudget: CostBudget = {}
  if (input.costBudget?.maxExtraCostRatio !== undefined) {
    costBudget.maxExtraCostRatio = unitInterval(input.costBudget.maxExtraCostRatio, 'costBudget.maxExtraCostRatio')
  }
  if (input.costBudget?.maxInspectorCalls !== undefined) {
    costBudget.maxInspectorCalls = positive(input.costBudget.maxInspectorCalls, 'costBudget.maxInspectorCalls')
  }
  const config: HarnessConfig = {
    enabled,
    inspectorModel,
    promptTemplate,
    template,
    runningMode,
    initialDetectionPolicy: {
      contextTokenInterval: positive(
        input.initialDetectionPolicy?.contextTokenInterval ?? DEFAULT_CONTEXT_TOKEN_INTERVAL,
        'initialDetectionPolicy.contextTokenInterval',
      ),
      compaction: input.initialDetectionPolicy?.compaction ?? true,
      random: input.initialDetectionPolicy?.random ?? true,
    },
    adaptiveLearning: input.adaptiveLearning ?? false,
    explorationRatio: unitInterval(input.explorationRatio ?? 0.1, 'explorationRatio'),
    costBudget,
    maxConcurrency: positive(input.maxConcurrency ?? 1, 'maxConcurrency'),
    interventionPolicy: { maxLevel },
    telemetry: {
      local: input.telemetry?.local ?? true,
      exportExperiments: input.telemetry?.exportExperiments ?? false,
    },
    ...promptTemplate === 'custom' ? { customTemplate: template.stages } : {},
    ...input.fixedProbes === undefined ? {} : { fixedProbes: input.fixedProbes },
  }
  return config
}
