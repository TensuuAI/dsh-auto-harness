import { ContractError } from '../contracts/json.ts'
import type { TemplateId } from '../templates/types.ts'
import { PROBE_DIFFICULTIES, PROBE_TYPES, type ProbeDifficulty, type ProbeType } from './verdict.ts'

export interface StoredProbe {
  id: string
  ruleId: string
  ruleDigest: string
  templateId: TemplateId
  provider: string
  model: string
  probeType: ProbeType
  difficulty: ProbeDifficulty
  question: string
  rubric: string
}

export interface ProbeQuery {
  ruleId: string
  ruleDigest: string
  templateId: TemplateId
  provider: string
  model: string
  probeType: ProbeType
  difficulty: ProbeDifficulty
}

export type ProbeInvalidationReason = 'rule-change' | 'new-model' | 'abnormal-result' | 'coverage-gap'

export interface ProbeInvalidation {
  reason: ProbeInvalidationReason
  ruleId?: string
  ruleDigest?: string
  templateId?: TemplateId
  provider?: string
  model?: string
  probeType?: ProbeType
  probeId?: string
}

export interface ProbeCoverage {
  present: readonly ProbeType[]
  missing: readonly ProbeType[]
}

/**
 * Optional cache of probes for stable rules.
 * A miss, a rule change, a new model, an abnormal result, or a coverage gap
 * means the inspector should generate again. The bank does not replace that.
 */
export class ProbeBank {
  private readonly entries = new Map<string, StoredProbe>()

  get size(): number {
    return this.entries.size
  }

  put(probe: StoredProbe): void {
    assertProbe(probe)
    this.entries.set(cacheKey(probe), probe)
  }

  find(query: ProbeQuery): StoredProbe | undefined {
    return this.entries.get(cacheKey(query))
  }

  coverage(query: Pick<ProbeQuery, 'ruleId' | 'ruleDigest' | 'templateId' | 'provider' | 'model'>): ProbeCoverage {
    const present = PROBE_TYPES.filter((probeType) => {
      return [...this.entries.values()].some((probe) => (
        probe.ruleId === query.ruleId
        && probe.ruleDigest === query.ruleDigest
        && probe.templateId === query.templateId
        && probe.provider === query.provider
        && probe.model === query.model
        && probe.probeType === probeType
      ))
    })
    return {
      present,
      missing: PROBE_TYPES.filter((probeType) => !present.includes(probeType)),
    }
  }

  invalidate(input: ProbeInvalidation): { removed: number; reason: ProbeInvalidationReason } {
    const matches = [...this.entries.entries()].filter(([, probe]) => covers(probe, input))
    if (input.reason === 'rule-change' && input.ruleId === undefined) {
      throw new ContractError('rule-change invalidation requires ruleId')
    }
    if (input.reason === 'new-model' && (input.provider === undefined || input.model === undefined)) {
      throw new ContractError('new-model invalidation requires provider and model')
    }
    if (input.reason === 'abnormal-result' && input.probeId === undefined) {
      throw new ContractError('abnormal-result invalidation requires probeId')
    }
    if (input.reason === 'coverage-gap' && input.ruleId === undefined) {
      throw new ContractError('coverage-gap invalidation requires ruleId')
    }
    for (const [key] of matches) this.entries.delete(key)
    return { removed: matches.length, reason: input.reason }
  }
}

function cacheKey(probe: ProbeQuery): string {
  return [
    probe.ruleId,
    probe.ruleDigest,
    probe.templateId,
    probe.provider,
    probe.model,
    probe.probeType,
    probe.difficulty,
  ].join('\u001f')
}

function covers(probe: StoredProbe, input: ProbeInvalidation): boolean {
  if (input.reason === 'rule-change') {
    if (probe.ruleId !== input.ruleId) return false
    return input.ruleDigest === undefined || probe.ruleDigest !== input.ruleDigest
  }
  if (input.reason === 'new-model') return probe.provider === input.provider && probe.model === input.model
  if (input.reason === 'abnormal-result') return probe.id === input.probeId
  if (probe.ruleId !== input.ruleId) return false
  if (input.templateId !== undefined && probe.templateId !== input.templateId) return false
  if (input.provider !== undefined && probe.provider !== input.provider) return false
  if (input.model !== undefined && probe.model !== input.model) return false
  if (input.probeType !== undefined && probe.probeType !== input.probeType) return false
  return true
}

function assertProbe(probe: StoredProbe): void {
  for (const label of ['id', 'ruleId', 'ruleDigest', 'provider', 'model', 'question', 'rubric'] as const) {
    if (probe[label].trim().length === 0) throw new ContractError(`probe ${label} must be non-empty`)
  }
  if (!(PROBE_TYPES as readonly string[]).includes(probe.probeType)) {
    throw new ContractError('probe probeType is unsupported')
  }
  if (!(PROBE_DIFFICULTIES as readonly string[]).includes(probe.difficulty)) {
    throw new ContractError('probe difficulty is unsupported')
  }
  if (!['standard', 'lightweight', 'strict', 'workflow', 'research', 'custom'].includes(probe.templateId)) {
    throw new ContractError('probe templateId is unsupported')
  }
}
