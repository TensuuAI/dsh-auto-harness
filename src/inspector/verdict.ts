import { ContractError } from '../contracts/json.ts'
import type { TemplateId } from '../templates/types.ts'

/** Structured inspector statuses from V0.2 section 8. */
export const VERDICT_STATUSES = [
  'Pass',
  'Partial',
  'Fail',
  'Inconclusive',
  'Stale',
  'Untested',
] as const

export type VerdictStatus = (typeof VERDICT_STATUSES)[number]

export const VERDICT_RISKS = ['none', 'low', 'medium', 'high'] as const

export type VerdictRisk = (typeof VERDICT_RISKS)[number]

export const VERDICT_ACTIONS = ['continue', 'notify', 'recheck', 'remind', 'pause', 'handoff'] as const

export type VerdictAction = (typeof VERDICT_ACTIONS)[number]

export const PROBE_TYPES = ['recall', 'comprehension', 'behavioral', 'conflict'] as const

export type ProbeType = (typeof PROBE_TYPES)[number]

export const PROBE_DIFFICULTIES = ['simple', 'medium', 'strict', 'complex'] as const

export type ProbeDifficulty = (typeof PROBE_DIFFICULTIES)[number]

/**
 * One structured judgement. A Pass is not a promise about later turns.
 * A Fail is not a claim that every rule has been lost.
 */
export interface InspectorVerdict {
  status: VerdictStatus
  snapshotId: string
  rationale: string
  risk: VerdictRisk
  ruleId?: string
  probeType?: ProbeType
  difficulty?: ProbeDifficulty
  templateId?: TemplateId
  action?: VerdictAction
}

const VERDICT_KEYS = new Set([
  'status',
  'snapshotId',
  'rationale',
  'risk',
  'ruleId',
  'probeType',
  'difficulty',
  'templateId',
  'action',
])

function record(value: unknown, label: string): { [key: string]: unknown } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ContractError(`${label} must be an object`)
  }
  return value as { [key: string]: unknown }
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ContractError(`${label} must be non-empty`)
  }
  return value
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T
  throw new ContractError(`${label} must be one of ${allowed.join(', ')}`)
}

export function assertVerdict(value: unknown): InspectorVerdict {
  const raw = record(value, 'verdict')
  for (const key of Object.keys(raw)) {
    if (!VERDICT_KEYS.has(key)) throw new ContractError(`verdict rejects "${key}"`)
  }
  const verdict: InspectorVerdict = {
    status: oneOf(raw['status'], VERDICT_STATUSES, 'verdict.status'),
    snapshotId: requireText(raw['snapshotId'], 'verdict.snapshotId'),
    rationale: requireText(raw['rationale'], 'verdict.rationale'),
    risk: oneOf(raw['risk'], VERDICT_RISKS, 'verdict.risk'),
  }
  if (raw['ruleId'] !== undefined) verdict.ruleId = requireText(raw['ruleId'], 'verdict.ruleId')
  if (raw['probeType'] !== undefined) verdict.probeType = oneOf(raw['probeType'], PROBE_TYPES, 'verdict.probeType')
  if (raw['difficulty'] !== undefined) verdict.difficulty = oneOf(raw['difficulty'], PROBE_DIFFICULTIES, 'verdict.difficulty')
  if (raw['templateId'] !== undefined) {
    verdict.templateId = oneOf(
      raw['templateId'],
      ['standard', 'lightweight', 'strict', 'workflow', 'research', 'custom'],
      'verdict.templateId',
    )
  }
  if (raw['action'] !== undefined) verdict.action = oneOf(raw['action'], VERDICT_ACTIONS, 'verdict.action')
  return verdict
}
