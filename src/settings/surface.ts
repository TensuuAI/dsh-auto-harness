import {
  DEFAULT_CONTEXT_TOKEN_INTERVAL,
  resolveHarnessConfig,
  type HarnessConfig,
} from '../config.ts'

/** Modes the settings page offers. They map onto the existing mode ceiling. */
export const SURFACE_MODES = ['observe', 'warn', 'intervene'] as const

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
export function surfaceOf(config: HarnessConfig): {
  enabled: boolean
  mode: SurfaceMode | 'custom'
  contextTokenInterval: number
} {
  const level = config.interventionPolicy.maxLevel
  let mode: SurfaceMode | 'custom' = 'custom'
  if (config.runningMode === 'observe' && level === 'L0') mode = 'observe'
  else if (config.runningMode === 'observe' && level === 'L1') mode = 'warn'
  else if (config.runningMode !== 'observe' && (level === 'L3' || level === 'L4' || level === 'L5')) mode = 'intervene'
  return {
    enabled: config.enabled,
    mode,
    contextTokenInterval: config.initialDetectionPolicy.contextTokenInterval,
  }
}

/**
 * Build the runtime config for one settings-page mode.
 * Observe stops at L0, warn at L1, and intervene at an L3 reminder.
 * None of these modes append to the primary session.
 */
export function harnessForSurface(input: {
  enabled: boolean
  mode: string
  contextTokenInterval: number
}): HarnessConfig {
  const mode: SurfaceMode = isSurfaceMode(input.mode) ? input.mode : 'observe'
  const interval = Number.isSafeInteger(input.contextTokenInterval) && input.contextTokenInterval >= 1
    ? input.contextTokenInterval
    : DEFAULT_CONTEXT_TOKEN_INTERVAL
  const runningMode = mode === 'intervene' ? 'assist' : 'observe'
  const maxLevel = mode === 'intervene' ? 'L3' : mode === 'warn' ? 'L1' : 'L0'
  return resolveHarnessConfig({
    enabled: input.enabled,
    inspectorModel: { provider: 'unset', model: 'unset' },
    runningMode,
    adaptiveLearning: true,
    initialDetectionPolicy: {
      contextTokenInterval: interval,
      compaction: true,
      random: false,
    },
    interventionPolicy: { maxLevel },
  })
}
