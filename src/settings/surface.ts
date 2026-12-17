import {
  DEFAULT_CONTEXT_TOKEN_INTERVAL,
  resolveHarnessConfig,
  type HarnessConfig,
  type InspectorModelConfig,
} from '../config.ts'
import {
  fixedProbePolicy,
  type FixedProbePolicy,
  type FixedRuleToggles,
  type FixedTriggerToggles,
} from './fixedProbes.ts'

/** Modes the settings page offers. They map onto the existing mode ceiling. */
export const SURFACE_MODES = ['observe', 'warn', 'intervene'] as const

/** Where the shared session panel is mounted. The top session tab is the default. */
export const PANEL_PLACEMENTS = ['session-tab', 'sidebar'] as const

export type PanelPlacement = (typeof PANEL_PLACEMENTS)[number]

export function panelPlacementOf(value: unknown): PanelPlacement {
  return value === 'sidebar' ? 'sidebar' : 'session-tab'
}

export type SurfaceMode = (typeof SURFACE_MODES)[number]

export type SettingSource<T> = T | { get(): T }

export function readSetting<T>(value: SettingSource<T> | undefined, fallback: T): T {
  if (value === undefined) return fallback
  if (typeof value === 'object' && value !== null && 'get' in value && typeof value.get === 'function') {
    return value.get()
  }
  return value as T
}

export function isSurfaceMode(value: string): value is SurfaceMode {
  return (SURFACE_MODES as readonly string[]).includes(value)
}

/**
 * Settings-page view of a harness config.
 * `custom` means the caller passed a config this page did not author.
 */
export interface SurfaceProbeInput {
  fixedProbes?: boolean
  triggers?: Partial<FixedTriggerToggles>
  rules?: Partial<FixedRuleToggles>
  smartProbes?: boolean
  smartModel?: string
}

export function surfaceOf(config: HarnessConfig): {
  enabled: boolean
  mode: SurfaceMode | 'custom'
  contextTokenInterval: number
  fixedProbes: boolean
  triggers: FixedTriggerToggles
  rules: FixedRuleToggles
  smartProbes: boolean
  smartModel: string
} {
  const level = config.interventionPolicy.maxLevel
  let mode: SurfaceMode | 'custom' = 'custom'
  if (config.runningMode === 'observe' && level === 'L0') mode = 'observe'
  else if (config.runningMode === 'observe' && level === 'L1') mode = 'warn'
  else if (config.runningMode !== 'observe' && (level === 'L3' || level === 'L4' || level === 'L5')) mode = 'intervene'
  const probes = config.fixedProbes ?? fixedProbePolicy()
  return {
    enabled: config.enabled,
    mode,
    contextTokenInterval: config.initialDetectionPolicy.contextTokenInterval,
    fixedProbes: probes.enabled,
    triggers: probes.triggers,
    rules: probes.rules,
    smartProbes: probes.smart,
    smartModel: probes.smartModel,
  }
}

/**
 * Build the runtime config for one settings-page mode.
 * Observe stops at L0, warn at L1, and intervene at an L3 reminder.
 * None of these modes append to the primary session.
 */
function inspectorModel(smartModel: string): InspectorModelConfig {
  const text = smartModel.trim()
  if (text.length === 0) return { provider: 'unset', model: 'unset' }
  const slash = text.indexOf('/')
  if (slash > 0 && slash < text.length - 1) {
    return { provider: text.slice(0, slash), model: text.slice(slash + 1) }
  }
  return { provider: 'deepseek', model: text }
}

export function harnessForSurface(input: {
  enabled: boolean
  mode: string
  contextTokenInterval: number
  probes?: SurfaceProbeInput
}): HarnessConfig {
  const mode: SurfaceMode = isSurfaceMode(input.mode) ? input.mode : 'observe'
  const interval = Number.isSafeInteger(input.contextTokenInterval) && input.contextTokenInterval >= 1
    ? input.contextTokenInterval
    : DEFAULT_CONTEXT_TOKEN_INTERVAL
  const runningMode = mode === 'intervene' ? 'assist' : 'observe'
  const maxLevel = mode === 'intervene' ? 'L3' : mode === 'warn' ? 'L1' : 'L0'
  const probes: FixedProbePolicy = fixedProbePolicy({
    ...input.probes?.fixedProbes === undefined ? {} : { enabled: input.probes.fixedProbes },
    ...input.probes?.triggers === undefined ? {} : { triggers: input.probes.triggers },
    ...input.probes?.rules === undefined ? {} : { rules: input.probes.rules },
    ...input.probes?.smartProbes === undefined ? {} : { smart: input.probes.smartProbes },
    ...input.probes?.smartModel === undefined ? {} : { smartModel: input.probes.smartModel },
  })
  return resolveHarnessConfig({
    enabled: input.enabled,
    inspectorModel: inspectorModel(probes.smartModel),
    runningMode,
    adaptiveLearning: probes.smart,
    initialDetectionPolicy: {
      contextTokenInterval: interval,
      compaction: probes.triggers.compaction,
      random: false,
    },
    interventionPolicy: { maxLevel },
    fixedProbes: probes,
  })
}
