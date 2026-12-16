import { isAbsolute } from 'node:path'
import { ContractError } from '../contracts/json.ts'
import { canonicalJson } from '../snapshot/canonical.ts'
import type { PromptTemplate, TemplateStage } from '../templates/types.ts'
import { assertIsolatedMetadata, metadataJson } from './isolation.ts'

/**
 * Fresh inspector session on DSH 0.3.0-rc.2 (`5cbf6b8d`).
 *
 * `ctx.agents.create({ sessionId, meta: { cwd }, agentOptions })` creates an
 * ordinary session. `buildSessionHeader` stores `isSeeded: false` when that
 * flag is omitted, and an omitted seed leaves the log empty. `parentSession`,
 * `origin`, `agentPreset`, `inheritedEventCount`, and `parentSource` stay
 * unset, so the new session does not inherit the primary log and does not
 * select a different preset.
 *
 * `@deepseek-ai/dsh-agent-instructions`, mounted by `dsh-base`, loads the
 * workspace chain on the new session's first eligible `agent/pre-step` from
 * `header.cwd`. This adapter does not read instruction files.
 */
export interface InspectorModelRoute {
  provider: string
  model: string
  reasoningEffort?: string
  maxTokens?: number
}

export interface OpenInspectorRequest {
  sessionId: string
  /** Absolute project directory. Native instruction loading uses this as `header.cwd`. */
  cwd: string
  /** Model B. A fresh log has no `model/selection`, so these options are the route. */
  model: InspectorModelRoute
}

/** The object passed to a structural `ctx.agents.create`. */
export interface InspectorCreateCall {
  sessionId: string
  meta: { cwd: string }
  agentOptions: InspectorModelRoute
}

export interface NativeSessionHandle {
  sessionId: string
  dispose(): Promise<void>
}

/** Host seam for `ctx.agents.create`. Implementations must not add a seed. */
export interface NativeSessionFactory {
  create(options: InspectorCreateCall): Promise<NativeSessionHandle>
}

export interface InspectorSession {
  sessionId: string
  cwd: string
  model: InspectorModelRoute
  createCall: InspectorCreateCall
  dispose(): Promise<void>
  render(template: PromptTemplate, stage: TemplateStage, metadata: unknown): string
}

const CREATE_KEYS = new Set(['sessionId', 'meta', 'agentOptions'])
const META_KEYS = new Set(['cwd'])
const ROUTE_KEYS = new Set(['provider', 'model', 'reasoningEffort', 'maxTokens'])

function requireText(value: string, label: string): string {
  if (value.trim().length === 0) throw new ContractError(`${label} must be non-empty`)
  return value
}

function isAbsoluteCwd(cwd: string): boolean {
  return isAbsolute(cwd) || /^[A-Za-z]:[\\/]/.test(cwd)
}

export function buildInspectorCreateCall(request: OpenInspectorRequest): InspectorCreateCall {
  const cwd = requireText(request.cwd, 'cwd')
  if (!isAbsoluteCwd(cwd)) throw new ContractError(`cwd must be an absolute path, got "${cwd}"`)
  const agentOptions: InspectorModelRoute = {
    provider: requireText(request.model.provider, 'model.provider'),
    model: requireText(request.model.model, 'model.model'),
  }
  if (request.model.reasoningEffort !== undefined) {
    agentOptions.reasoningEffort = requireText(request.model.reasoningEffort, 'model.reasoningEffort')
  }
  if (request.model.maxTokens !== undefined) {
    if (!Number.isSafeInteger(request.model.maxTokens) || request.model.maxTokens < 1) {
      throw new ContractError('model.maxTokens must be a positive integer')
    }
    agentOptions.maxTokens = request.model.maxTokens
  }
  const call: InspectorCreateCall = {
    sessionId: requireText(request.sessionId, 'sessionId'),
    meta: { cwd },
    agentOptions,
  }
  assertInspectorCreateCall(call)
  return call
}

/** Reject lineage, seed, and preset fields that would couple the inspector to the primary session. */
export function assertInspectorCreateCall(value: object): InspectorCreateCall {
  const raw = value as { [key: string]: unknown }
  for (const key of Object.keys(raw)) {
    if (!CREATE_KEYS.has(key)) throw new ContractError(`inspector create rejects "${key}"`)
  }
  const meta = raw['meta']
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
    throw new ContractError('inspector create meta must be an object')
  }
  for (const key of Object.keys(meta)) {
    if (!META_KEYS.has(key)) throw new ContractError(`inspector create meta rejects "${key}"`)
  }
  const route = raw['agentOptions']
  if (route === null || typeof route !== 'object' || Array.isArray(route)) {
    throw new ContractError('inspector create agentOptions must be an object')
  }
  for (const key of Object.keys(route)) {
    if (!ROUTE_KEYS.has(key)) throw new ContractError(`inspector create agentOptions rejects "${key}"`)
  }
  return buildChecked(raw, meta as { cwd?: unknown }, route as { [key: string]: unknown })
}

function buildChecked(
  raw: { [key: string]: unknown },
  meta: { cwd?: unknown },
  route: { [key: string]: unknown },
): InspectorCreateCall {
  if (typeof raw['sessionId'] !== 'string' || typeof meta.cwd !== 'string') {
    throw new ContractError('inspector create is missing sessionId or cwd')
  }
  if (typeof route['provider'] !== 'string' || typeof route['model'] !== 'string') {
    throw new ContractError('inspector create is missing the inspector model')
  }
  if (raw['sessionId'].trim().length === 0 || route['provider'].trim().length === 0 || route['model'].trim().length === 0) {
    throw new ContractError('inspector create requires a session id and a model route')
  }
  if (meta.cwd.trim().length === 0 || !isAbsoluteCwd(meta.cwd)) {
    throw new ContractError(`cwd must be an absolute path, got "${meta.cwd}"`)
  }
  const agentOptions: InspectorModelRoute = { provider: route['provider'], model: route['model'] }
  if (typeof route['reasoningEffort'] === 'string') agentOptions.reasoningEffort = route['reasoningEffort']
  if (route['maxTokens'] !== undefined) {
    if (typeof route['maxTokens'] !== 'number' || !Number.isSafeInteger(route['maxTokens']) || route['maxTokens'] < 1) {
      throw new ContractError('model.maxTokens must be a positive integer')
    }
    agentOptions.maxTokens = route['maxTokens']
  }
  return { sessionId: raw['sessionId'], meta: { cwd: meta.cwd }, agentOptions }
}

export function renderInspectorPrompt(template: PromptTemplate, stage: TemplateStage, metadata: unknown): string {
  const isolated = assertIsolatedMetadata(metadata)
  const instructions = template.stages[stage]
  return `${instructions}\n\nIsolated metadata:\n${canonicalJson(metadataJson(isolated))}`
}

export async function openInspectorSession(
  factory: NativeSessionFactory,
  request: OpenInspectorRequest,
): Promise<InspectorSession> {
  const createCall = buildInspectorCreateCall(request)
  const handle = await factory.create(createCall)
  return {
    sessionId: handle.sessionId,
    cwd: createCall.meta.cwd,
    model: createCall.agentOptions,
    createCall,
    dispose: () => handle.dispose(),
    render(template, stage, metadata) {
      return renderInspectorPrompt(template, stage, metadata)
    },
  }
}
