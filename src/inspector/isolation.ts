import { ContractError, isJsonValue, type JsonValue } from '../contracts/json.ts'
import {
  assertVerdict,
  type InspectorVerdict,
  type ProbeDifficulty,
  type ProbeType,
} from './verdict.ts'

/**
 * Fields an inspector may see, matching V0.2 section 5.2.
 * Native workspace instructions are loaded by DSH into the inspector session.
 * They are not copied from the primary transcript into this object.
 */
export interface InspectorMetadata {
  snapshotId: string
  detectionPrompt: string
  subjectModel: SubjectModelView
  contextTokens: number
  turn: number
  compaction: CompactionView
  priorVerdicts: readonly InspectorVerdict[]
  cost: CostView
  modelProfile?: ModelProfileView
  probeAnswers?: readonly ProbeAnswer[]
  behaviorChecks?: readonly BehaviorCheck[]
}

export interface SubjectModelView {
  provider: string
  model: string
  reasoningEffort?: string
  temperature?: number
  maxTokens?: number
}

export interface CompactionView {
  summaryCount: number
  surfaceReplaceGeneration: number | null
  activeCompactionId: string | null
}

export interface ModelProfileView {
  provider: string
  model: string
  sampleCount: number
  strategyVersion: string
  reasoningEffort?: string
}

export interface ProbeAnswer {
  probeId: string
  probeType: ProbeType
  text: string
  difficulty?: ProbeDifficulty
  toolIntents?: readonly ProbeToolIntent[]
}

export interface ProbeToolIntent {
  name: string
  arguments: JsonValue
}

export interface BehaviorCheck {
  ruleId: string
  kind: 'tool_call' | 'command' | 'diff'
  summary: string
}

export interface CostView {
  cacheHitRate?: number
  latencyMs?: number
  inspectorCost?: number
  probeCost?: number
  extraCostRatio?: number
}

const METADATA_KEYS = new Set([
  'snapshotId',
  'detectionPrompt',
  'subjectModel',
  'contextTokens',
  'turn',
  'compaction',
  'priorVerdicts',
  'cost',
  'modelProfile',
  'probeAnswers',
  'behaviorChecks',
])

const SUBJECT_KEYS = new Set(['provider', 'model', 'reasoningEffort', 'temperature', 'maxTokens'])
const COMPACTION_KEYS = new Set(['summaryCount', 'surfaceReplaceGeneration', 'activeCompactionId'])
const PROFILE_KEYS = new Set(['provider', 'model', 'sampleCount', 'strategyVersion', 'reasoningEffort'])
const ANSWER_KEYS = new Set(['probeId', 'probeType', 'text', 'difficulty', 'toolIntents'])
const INTENT_KEYS = new Set(['name', 'arguments'])
const CHECK_KEYS = new Set(['ruleId', 'kind', 'summary'])
const COST_KEYS = new Set(['cacheHitRate', 'latencyMs', 'inspectorCost', 'probeCost', 'extraCostRatio'])

function record(value: unknown, label: string): { [key: string]: unknown } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ContractError(`${label} must be an object`)
  }
  return value as { [key: string]: unknown }
}

function rejectUnknown(raw: { [key: string]: unknown }, allowed: ReadonlySet<string>, label: string): void {
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) throw new ContractError(`${label} rejects "${key}"`)
  }
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ContractError(`${label} must be non-empty`)
  }
  return value
}

function whole(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ContractError(`${label} must be a non-negative integer`)
  }
  return value
}

function optionalText(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined
  return requireText(value, label)
}

function optionalFinite(value: unknown, label: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ContractError(`${label} must be a finite number`)
  }
  return value
}

function subjectModel(value: unknown): SubjectModelView {
  const raw = record(value, 'subjectModel')
  rejectUnknown(raw, SUBJECT_KEYS, 'subjectModel')
  const model: SubjectModelView = {
    provider: requireText(raw['provider'], 'subjectModel.provider'),
    model: requireText(raw['model'], 'subjectModel.model'),
  }
  const effort = optionalText(raw['reasoningEffort'], 'subjectModel.reasoningEffort')
  if (effort !== undefined) model.reasoningEffort = effort
  const temperature = optionalFinite(raw['temperature'], 'subjectModel.temperature')
  if (temperature !== undefined) model.temperature = temperature
  if (raw['maxTokens'] !== undefined) {
    const maxTokens = whole(raw['maxTokens'], 'subjectModel.maxTokens')
    if (maxTokens < 1) throw new ContractError('subjectModel.maxTokens must be a positive integer')
    model.maxTokens = maxTokens
  }
  return model
}

function compaction(value: unknown): CompactionView {
  const raw = record(value, 'compaction')
  rejectUnknown(raw, COMPACTION_KEYS, 'compaction')
  const generation = raw['surfaceReplaceGeneration']
  if (generation !== null && (typeof generation !== 'number' || !Number.isSafeInteger(generation) || generation < 0)) {
    throw new ContractError('compaction.surfaceReplaceGeneration must be a non-negative integer or null')
  }
  const active = raw['activeCompactionId']
  if (active !== null && (typeof active !== 'string' || active.length === 0)) {
    throw new ContractError('compaction.activeCompactionId must be a non-empty string or null')
  }
  return {
    summaryCount: whole(raw['summaryCount'], 'compaction.summaryCount'),
    surfaceReplaceGeneration: generation,
    activeCompactionId: active,
  }
}

function modelProfile(value: unknown): ModelProfileView {
  const raw = record(value, 'modelProfile')
  rejectUnknown(raw, PROFILE_KEYS, 'modelProfile')
  const profile: ModelProfileView = {
    provider: requireText(raw['provider'], 'modelProfile.provider'),
    model: requireText(raw['model'], 'modelProfile.model'),
    sampleCount: whole(raw['sampleCount'], 'modelProfile.sampleCount'),
    strategyVersion: requireText(raw['strategyVersion'], 'modelProfile.strategyVersion'),
  }
  const effort = optionalText(raw['reasoningEffort'], 'modelProfile.reasoningEffort')
  if (effort !== undefined) profile.reasoningEffort = effort
  return profile
}

function toolIntent(value: unknown, index: number): ProbeToolIntent {
  const raw = record(value, `probeAnswers toolIntent ${String(index)}`)
  rejectUnknown(raw, INTENT_KEYS, `probeAnswers toolIntent ${String(index)}`)
  if (!isJsonValue(raw['arguments'])) {
    throw new ContractError(`probeAnswers toolIntent ${String(index)} arguments must be JSON`)
  }
  return {
    name: requireText(raw['name'], `probeAnswers toolIntent ${String(index)} name`),
    arguments: raw['arguments'],
  }
}

function probeAnswer(value: unknown, index: number): ProbeAnswer {
  const raw = record(value, `probeAnswers[${String(index)}]`)
  rejectUnknown(raw, ANSWER_KEYS, `probeAnswers[${String(index)}]`)
  const answer: ProbeAnswer = {
    probeId: requireText(raw['probeId'], `probeAnswers[${String(index)}].probeId`),
    probeType: requireText(raw['probeType'], `probeAnswers[${String(index)}].probeType`) as ProbeType,
    text: requireText(raw['text'], `probeAnswers[${String(index)}].text`),
  }
  if (!['recall', 'comprehension', 'behavioral', 'conflict'].includes(answer.probeType)) {
    throw new ContractError(`probeAnswers[${String(index)}].probeType is unsupported`)
  }
  if (raw['difficulty'] !== undefined) {
    const difficulty = requireText(raw['difficulty'], `probeAnswers[${String(index)}].difficulty`)
    if (!['simple', 'medium', 'strict', 'complex'].includes(difficulty)) {
      throw new ContractError(`probeAnswers[${String(index)}].difficulty is unsupported`)
    }
    answer.difficulty = difficulty as ProbeDifficulty
  }
  if (raw['toolIntents'] !== undefined) {
    if (!Array.isArray(raw['toolIntents'])) throw new ContractError(`probeAnswers[${String(index)}].toolIntents must be an array`)
    answer.toolIntents = raw['toolIntents'].map((intent, intentIndex) => toolIntent(intent, intentIndex))
  }
  return answer
}

function behaviorCheck(value: unknown, index: number): BehaviorCheck {
  const raw = record(value, `behaviorChecks[${String(index)}]`)
  rejectUnknown(raw, CHECK_KEYS, `behaviorChecks[${String(index)}]`)
  const kind = requireText(raw['kind'], `behaviorChecks[${String(index)}].kind`)
  if (kind !== 'tool_call' && kind !== 'command' && kind !== 'diff') {
    throw new ContractError(`behaviorChecks[${String(index)}].kind is unsupported`)
  }
  return {
    ruleId: requireText(raw['ruleId'], `behaviorChecks[${String(index)}].ruleId`),
    kind,
    summary: requireText(raw['summary'], `behaviorChecks[${String(index)}].summary`),
  }
}

function cost(value: unknown): CostView {
  const raw = record(value, 'cost')
  rejectUnknown(raw, COST_KEYS, 'cost')
  const view: CostView = {}
  const hit = optionalFinite(raw['cacheHitRate'], 'cost.cacheHitRate')
  if (hit !== undefined) {
    if (hit < 0 || hit > 1) throw new ContractError('cost.cacheHitRate must be between 0 and 1')
    view.cacheHitRate = hit
  }
  const latency = optionalFinite(raw['latencyMs'], 'cost.latencyMs')
  if (latency !== undefined) {
    if (latency < 0) throw new ContractError('cost.latencyMs must be non-negative')
    view.latencyMs = latency
  }
  for (const key of ['inspectorCost', 'probeCost', 'extraCostRatio'] as const) {
    const amount = optionalFinite(raw[key], `cost.${key}`)
    if (amount !== undefined) {
      if (amount < 0) throw new ContractError(`cost.${key} must be non-negative`)
      view[key] = amount
    }
  }
  return view
}

function arrayOf<T>(value: unknown, label: string, map: (item: unknown, index: number) => T): T[] {
  if (!Array.isArray(value)) throw new ContractError(`${label} must be an array`)
  return value.map(map)
}

/** Accept section 5.2 metadata and reject primary chat, tool history, and reasoning traces. */
export function assertIsolatedMetadata(value: unknown): InspectorMetadata {
  const raw = record(value, 'inspector metadata')
  rejectUnknown(raw, METADATA_KEYS, 'inspector metadata')
  const metadata: InspectorMetadata = {
    snapshotId: requireText(raw['snapshotId'], 'snapshotId'),
    detectionPrompt: requireText(raw['detectionPrompt'], 'detectionPrompt'),
    subjectModel: subjectModel(raw['subjectModel']),
    contextTokens: whole(raw['contextTokens'], 'contextTokens'),
    turn: whole(raw['turn'], 'turn'),
    compaction: compaction(raw['compaction']),
    priorVerdicts: raw['priorVerdicts'] === undefined
      ? []
      : arrayOf(raw['priorVerdicts'], 'priorVerdicts', (item) => assertVerdict(item)),
    cost: cost(raw['cost']),
  }
  if (raw['modelProfile'] !== undefined) metadata.modelProfile = modelProfile(raw['modelProfile'])
  if (raw['probeAnswers'] !== undefined) {
    metadata.probeAnswers = arrayOf(raw['probeAnswers'], 'probeAnswers', probeAnswer)
  }
  if (raw['behaviorChecks'] !== undefined) {
    metadata.behaviorChecks = arrayOf(raw['behaviorChecks'], 'behaviorChecks', behaviorCheck)
  }
  return metadata
}

/** JSON object used in the inspector prompt. Optional fields stay omitted. */
export function metadataJson(metadata: InspectorMetadata): { [key: string]: JsonValue } {
  const body: { [key: string]: JsonValue } = {
    snapshotId: metadata.snapshotId,
    detectionPrompt: metadata.detectionPrompt,
    subjectModel: subjectJson(metadata.subjectModel),
    contextTokens: metadata.contextTokens,
    turn: metadata.turn,
    compaction: {
      summaryCount: metadata.compaction.summaryCount,
      surfaceReplaceGeneration: metadata.compaction.surfaceReplaceGeneration,
      activeCompactionId: metadata.compaction.activeCompactionId,
    },
    priorVerdicts: metadata.priorVerdicts.map(verdictJson),
    cost: costJson(metadata.cost),
  }
  if (metadata.modelProfile !== undefined) body['modelProfile'] = profileJson(metadata.modelProfile)
  if (metadata.probeAnswers !== undefined) body['probeAnswers'] = metadata.probeAnswers.map(answerJson)
  if (metadata.behaviorChecks !== undefined) {
    body['behaviorChecks'] = metadata.behaviorChecks.map((check) => ({
      ruleId: check.ruleId,
      kind: check.kind,
      summary: check.summary,
    }))
  }
  return body
}

function subjectJson(model: SubjectModelView): JsonValue {
  const body: { [key: string]: JsonValue } = { provider: model.provider, model: model.model }
  if (model.reasoningEffort !== undefined) body['reasoningEffort'] = model.reasoningEffort
  if (model.temperature !== undefined) body['temperature'] = model.temperature
  if (model.maxTokens !== undefined) body['maxTokens'] = model.maxTokens
  return body
}

function profileJson(profile: ModelProfileView): JsonValue {
  const body: { [key: string]: JsonValue } = {
    provider: profile.provider,
    model: profile.model,
    sampleCount: profile.sampleCount,
    strategyVersion: profile.strategyVersion,
  }
  if (profile.reasoningEffort !== undefined) body['reasoningEffort'] = profile.reasoningEffort
  return body
}

function verdictJson(verdict: InspectorVerdict): JsonValue {
  const body: { [key: string]: JsonValue } = {
    status: verdict.status,
    snapshotId: verdict.snapshotId,
    rationale: verdict.rationale,
    risk: verdict.risk,
  }
  if (verdict.ruleId !== undefined) body['ruleId'] = verdict.ruleId
  if (verdict.probeType !== undefined) body['probeType'] = verdict.probeType
  if (verdict.difficulty !== undefined) body['difficulty'] = verdict.difficulty
  if (verdict.templateId !== undefined) body['templateId'] = verdict.templateId
  if (verdict.action !== undefined) body['action'] = verdict.action
  return body
}

function answerJson(answer: ProbeAnswer): JsonValue {
  const body: { [key: string]: JsonValue } = {
    probeId: answer.probeId,
    probeType: answer.probeType,
    text: answer.text,
  }
  if (answer.difficulty !== undefined) body['difficulty'] = answer.difficulty
  if (answer.toolIntents !== undefined) {
    body['toolIntents'] = answer.toolIntents.map((intent) => ({
      name: intent.name,
      arguments: intent.arguments,
    }))
  }
  return body
}

function costJson(costView: CostView): JsonValue {
  const body: { [key: string]: JsonValue } = {}
  if (costView.cacheHitRate !== undefined) body['cacheHitRate'] = costView.cacheHitRate
  if (costView.latencyMs !== undefined) body['latencyMs'] = costView.latencyMs
  if (costView.inspectorCost !== undefined) body['inspectorCost'] = costView.inspectorCost
  if (costView.probeCost !== undefined) body['probeCost'] = costView.probeCost
  if (costView.extraCostRatio !== undefined) body['extraCostRatio'] = costView.extraCostRatio
  return body
}
