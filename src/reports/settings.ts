import { readSetting, type SettingSource } from '../settings/surface.ts'
import { cleanupDaysOf } from './cleanup.ts'
import { normalizeRetention } from '../session/lifecycle.ts'
import {
  DEFAULT_DETECTION,
  type DetectionSettings,
  type ProbeDifficulty,
  type ProbeTemplateId,
} from './types.ts'

export interface DetectionSources {
  enabled?: SettingSource<boolean>
  inspectorModel?: SettingSource<string>
  inspectorReasoningEffort?: SettingSource<string>
  tokenNodes?: SettingSource<string>
  detectCompaction?: SettingSource<boolean>
  detectManual?: SettingSource<boolean>
  smartNodes?: SettingSource<boolean>
  probeTemplate?: SettingSource<string>
  probeInstructions?: SettingSource<string>
  probeDifficulty?: SettingSource<string>
  probeCount?: SettingSource<number>
  smartStrategy?: SettingSource<boolean>
  reportPrompt?: SettingSource<string>
  extraCostCap?: SettingSource<number>
  retention?: SettingSource<string>
  cleanupEnabled?: SettingSource<boolean>
  cleanupDays?: SettingSource<number>
}

export function detectionFrom(config: DetectionSources): DetectionSettings {
  const count = Math.floor(readSetting(config.probeCount, DEFAULT_DETECTION.probeCount))
  const cap = readSetting(config.extraCostCap, DEFAULT_DETECTION.extraCostCap)
  return {
    enabled: readSetting(config.enabled, DEFAULT_DETECTION.enabled),
    inspectorModel: readSetting(config.inspectorModel, DEFAULT_DETECTION.inspectorModel).trim(),
    inspectorReasoningEffort: readSetting(config.inspectorReasoningEffort, DEFAULT_DETECTION.inspectorReasoningEffort).trim(),
    tokenNodes: readSetting(config.tokenNodes, DEFAULT_DETECTION.tokenNodes),
    detectCompaction: readSetting(config.detectCompaction, DEFAULT_DETECTION.detectCompaction),
    detectManual: readSetting(config.detectManual, DEFAULT_DETECTION.detectManual),
    smartNodes: readSetting(config.smartNodes, DEFAULT_DETECTION.smartNodes),
    probeTemplate: templateOf(readSetting(config.probeTemplate, DEFAULT_DETECTION.probeTemplate)),
    probeInstructions: readSetting(config.probeInstructions, DEFAULT_DETECTION.probeInstructions),
    probeDifficulty: difficultyOf(readSetting(config.probeDifficulty, DEFAULT_DETECTION.probeDifficulty)),
    probeCount: Math.min(8, Math.max(1, Number.isFinite(count) ? count : DEFAULT_DETECTION.probeCount)),
    smartStrategy: readSetting(config.smartStrategy, DEFAULT_DETECTION.smartStrategy),
    reportPrompt: readSetting(config.reportPrompt, DEFAULT_DETECTION.reportPrompt),
    extraCostCap: typeof cap === 'number' && Number.isFinite(cap) ? Math.min(1, Math.max(0, cap)) : DEFAULT_DETECTION.extraCostCap,
    retention: normalizeRetention(readSetting(config.retention, DEFAULT_DETECTION.retention)),
    cleanupEnabled: readSetting(config.cleanupEnabled, DEFAULT_DETECTION.cleanupEnabled),
    cleanupDays: cleanupDaysOf(readSetting(config.cleanupDays, DEFAULT_DETECTION.cleanupDays)),
  }
}

export function splitRoute(route: string, fallback: { provider: string, model: string }): { provider: string, model: string } {
  const trimmed = route.trim()
  if (trimmed.length === 0) return fallback
  const slash = trimmed.indexOf('/')
  if (slash <= 0 || slash === trimmed.length - 1) return { provider: fallback.provider, model: trimmed }
  return { provider: trimmed.slice(0, slash), model: trimmed.slice(slash + 1) }
}

function templateOf(value: string): ProbeTemplateId {
  if (value === 'lightweight' || value === 'strict') return value
  return 'standard'
}

function difficultyOf(value: string): ProbeDifficulty {
  if (value === 'simple' || value === 'strict') return value
  return 'mixed'
}
