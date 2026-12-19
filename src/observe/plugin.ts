import { basename, dirname, join } from 'node:path'
import type { ProbeRequest } from '../contracts/probe.ts'
import type { ProbeResult } from '../contracts/runner.ts'
import type { ProbeRunner } from '../probeRunner/runner.ts'
import { DEFAULT_CONTEXT_TOKEN_INTERVAL, resolveHarnessConfig, type HarnessConfig } from '../config.ts'
import { priceFromModelInfo, sessionCostStatuses } from '../reports/cost.ts'
import { DetectionError } from '../reports/run.ts'
import { detectionFrom } from '../reports/settings.ts'
import { snapshotFromStoredContext, storedContextTokens, type StoredEvent, type StoredModel } from '../reports/storedContext.ts'
import { CLEANUP_INTERVAL_MS, runResultCleanup, startResultCleanup } from '../reports/cleanup.ts'
import { LiveDetection } from '../reports/live.ts'
import { OwnedSessionLedger } from '../session/owned.ts'
import {
  appendLiveDescriptor,
  descriptorTargets,
  repairHarnessDescriptor,
  repairHarnessDescriptors,
  type DescriptorRepairHost,
  type DescriptorStore,
  type LiveDescriptorSession,
} from '../session/descriptor.ts'
import { openProbeFork, type ProbeForkHost } from '../session/forkHost.ts'
import { inspectorCreateOptions } from '../session/inspector.ts'
import { ReportStore } from '../reports/store.ts'
import { readSessionTranscript, roundDocument } from '../reports/transcript.ts'
import type { DetectionReport } from '../reports/types.ts'
import { ReportLanguage } from '../reports/language.ts'
import { checkSessionId, localeFromBody, readCheckBody } from '../settings/checkTarget.ts'
import { StatusBoard, type StatusSettings } from '../settings/status.ts'
import { fixedProbePolicy, type FixedRuleToggles, type FixedTriggerToggles } from '../settings/fixedProbes.ts'
import { harnessForSurface, panelPlacementOf, readSetting, surfaceOf, type PanelPlacement, type SettingSource, type SurfaceMode } from '../settings/surface.ts'
import { readTurnUsage } from '../usage/turnUsage.ts'
import { SessionUsage } from '../usage/sessionUsage.ts'
import { ObserveCapture, type ObserveCaptureOptions } from './capture.ts'
import { HarnessRuntime, type HarnessNotice } from './runtime.ts'
import type { ObserveHost, SessionLike } from './types.ts'

export const name = 'dsh-auto-harness-observe'

interface StatusRequest {
  method?: string
  url?: string
  on?(event: 'data' | 'end' | 'error', listener: (chunk?: Buffer | string) => void): void
}

interface StatusResponse {
  headersSent?: boolean
  writeHead(code: number, headers?: Record<string, string>): void
  end(body?: string): void
}

interface WebServerLike {
  register(route: {
    kind: 'exact'
    path: string
    auth: 'required'
    handler: (req: StatusRequest, res: StatusResponse) => void
  }): () => void
}

interface SettingsLike {
  configure(presentation: { auto: boolean }, owner: unknown): () => void
}

interface CordisHost extends ObserveHost {
  fiber?: { ctx?: { fiber?: unknown } }
  inject?: (deps: readonly string[], callback: (ctx: CordisHost) => void) => unknown
  effect?: (execute: () => (() => void)) => unknown
  webServer?: WebServerLike
  settings?: SettingsLike
}

export interface ObservePluginConfig {
  runId?: string
  now?: () => string
  harness?: HarnessConfig
  enabled?: SettingSource<boolean>
  mode?: SettingSource<SurfaceMode>
  contextTokenInterval?: SettingSource<number>
  fixedProbes?: SettingSource<boolean>
  triggers?: SettingSource<FixedTriggerToggles>
  rules?: SettingSource<FixedRuleToggles>
  smartProbes?: SettingSource<boolean>
  smartModel?: SettingSource<string>
  panelPlacement?: SettingSource<PanelPlacement>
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
  cleanupEnabled?: SettingSource<boolean>
  cleanupDays?: SettingSource<number>
  /** How often old reports are pruned. Tests use a short interval. */
  cleanupIntervalMs?: number
  cooldownMs?: number
  sample?: () => number
  clock?: () => number
  maxReminders?: number
  reminderWindowMs?: number
  onNotice?: (notice: HarnessNotice) => void
  tracePath?: string
  status?: StatusBoard
  /** Overrides the profile status file. An empty string keeps the board in memory. */
  statusPath?: string
}

function legacyHarness(): HarnessConfig {
  return resolveHarnessConfig({
    enabled: true,
    inspectorModel: { provider: 'unset', model: 'unset' },
    runningMode: 'observe',
    adaptiveLearning: true,
  })
}

function currentHarness(config: ObservePluginConfig): HarnessConfig {
  if (config.harness !== undefined) return config.harness
  if (
    config.mode === undefined
    && config.fixedProbes === undefined
    && config.triggers === undefined
    && config.rules === undefined
    && config.smartProbes === undefined
  ) return legacyHarness()
  const probes = fixedProbePolicy({
    enabled: readSetting(config.fixedProbes, true),
    triggers: readSetting(config.triggers, undefined),
    rules: readSetting(config.rules, undefined),
    smart: readSetting(config.smartProbes, false),
    smartModel: readSetting(config.smartModel, ''),
  })
  return harnessForSurface({
    enabled: readSetting(config.enabled, true),
    mode: readSetting(config.mode, 'observe'),
    contextTokenInterval: readSetting(config.contextTokenInterval, DEFAULT_CONTEXT_TOKEN_INTERVAL),
    probes: {
      fixedProbes: probes.enabled,
      triggers: probes.triggers,
      rules: probes.rules,
      smartProbes: probes.smart,
      smartModel: probes.smartModel,
    },
  })
}

function tracePath(config: ObservePluginConfig): string | undefined {
  if (config.tracePath !== undefined) return config.tracePath
  const fromEnv = process.env.HARNESS_TRACE
  if (fromEnv === undefined || fromEnv.trim().length === 0) return undefined
  return fromEnv
}

/**
 * Standalone Cordis plugin. Registers `llm/stream` and `session/event`.
 * A detection session it creates is denied at `tools/pre-execute` so that
 * session answers in text. The plugin does not register a tool, does not call
 * `tools.execute`, and does not append `tool/call` on the primary session.
 */
export function apply(ctx: ObserveHost, config: ObservePluginConfig = {}): ObserveCapture {
  const options: ObserveCaptureOptions = {
    runId: config.runId ?? 'observe',
    ...config.now === undefined ? {} : { now: config.now },
  }
  const capture = new ObserveCapture(options)
  const status = config.status ?? new StatusBoard(storeOptions(statusFile(ctx, config)))
  const runtimeOptions = {
    capture,
    config: () => currentHarness(config),
    cooldownMs: config.cooldownMs ?? 60_000,
    sample: config.sample ?? (() => 0.99),
    clock: config.clock ?? (() => Date.now()),
    maxReminders: config.maxReminders ?? 3,
    reminderWindowMs: config.reminderWindowMs ?? 600_000,
    status,
    ...config.onNotice === undefined ? {} : { onNotice: config.onNotice },
  }
  const traced = tracePath(config)
  const reportPath = reportsFile(ctx, config)
  const reports = new ReportStore(reportPath)
  const primary = new SessionUsage(reportPath && join(dirname(reportPath), 'primary-usage.json'))
  const ledger = new OwnedSessionLedger(ownedFile(ctx, config))
  const languages = new ReportLanguage(languageFile(ctx, config))
  const attention: { remind: (text: string) => void } = { remind: () => undefined }
  const live = new LiveDetection(
    reports,
    () => detectionFrom(config),
    () => new Date().toISOString(),
    () => Date.now(),
    ledger,
    () => languages.current(),
    (report) => { attention.remind(report.recommendation) },
  )
  for (const report of reports.list()) {
    if (typeof report.inspectorSessionId === 'string') live.claimHidden('inspector', report.inspectorSessionId)
    for (const id of report.probeSessionIds ?? []) live.claimHidden('probe', id)
  }
  const stopCleanup = startResultCleanup({
    intervalMs: config.cleanupIntervalMs ?? CLEANUP_INTERVAL_MS,
    run: () => {
      const detection = detectionFrom(config)
      runResultCleanup({
        reports,
        status,
        enabled: detection.cleanupEnabled,
        days: detection.cleanupDays,
        nowMs: (config.clock ?? Date.now)(),
      })
    },
  })
  const effect = (ctx as { effect?: (setup: () => () => void) => unknown }).effect
  if (typeof effect === 'function') effect(() => stopCleanup)
  const sessionLogs: { read?: (sessionId: string) => SessionLike | undefined } = {}
  const runtime = new HarnessRuntime({
    ...runtimeOptions,
    ...traced === undefined ? {} : { tracePath: traced },
    onTurnComplete: async (snapshot, manual, usage) => {
      if (live.isInternalSession(snapshot.sessionId)) return
      await primary.project(snapshot.sessionId, usage, snapshot.model)
      const contextTokens = usage && usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
      if (manual) {
        const detection = detectionFrom(config)
        if (!detection.enabled || !detection.detectManual) return
        void live.run(snapshot, 'manual', contextTokens).catch(() => undefined)
        return
      }
      void live.runAutomatic(snapshot, contextTokens).catch(() => undefined)
    },
  })
  attention.remind = (text) => { runtime.queueAttentionReminder(text) }
  const prepareHidden: { current: (sessionId: string) => Promise<void> } = {
    current: async () => {
      throw new Error('prepare')
    },
  }
  mountDetection(ctx, live, sessionLogs, reports, prepareHidden, status, primary)
  mountStatus(
    ctx,
    status,
    () => ({
      ...surfaceOf(currentHarness(config)),
      panelPlacement: panelPlacementOf(readSetting(config.panelPlacement, 'session-tab')),
      ...detectionFrom(config),
    }),
    {
      reportsError: () => reports.loadError() ?? primary.error,
      spentBySession: () => reports.spentBySession(),
      primary,
      reports,
      live,
    },
    {
      reports: () => reports.list(),
      models: () => live.listModels(),
      detect: (sessionId) => {
        if (!live.ready()) return Promise.reject(new DetectionError('inspector'))
        return live.runManual(sessionId, runtime.snapshotOf(sessionId))
      },
      rememberLocale: (locale) => { languages.remember(locale) },
      reportLocale: () => languages.current(),
      prepare: (sessionId) => prepareHidden.current(sessionId),
    },
  )
  ctx.on('llm/stream', (request, next) => {
    const parentSessionId = parentOf(ctx, request.sessionId)
    const internal = live.isInternalSession(request.sessionId)
    const internalParent = live.isInternalSession(parentSessionId)
    if (live.claims(request) || internal || internalParent) {
      if (!internal) return next()
      // Keep the request snapshot for isolation checks. Do not run a turn check.
      capture.recordRequest(request)
      return (async function* () {
        let usage: ReturnType<typeof readTurnUsage>
        try {
          for await (const chunk of next()) {
            usage = readTurnUsage(chunk) ?? usage
            yield chunk
          }
        } finally {
          if (usage) live.noteHiddenUsage(request.sessionId, usage)
        }
      })()
    }
    const start = capture.telemetry().length
    if (request.sessionId !== undefined) {
      const logged = sessionLogs.read?.(request.sessionId)
      if (logged !== undefined) {
        capture.adoptLoggedSummaries(request.sessionId, logged, true)
        void primary.sync(logged)
      }
    }
    const snapshot = capture.recordRequest(request)
    const written = runtime.prepare(request)
    if (!written.injected) runtime.acceptPrompt(snapshot.systemPrompt)
    return runtime.follow(capture.forwardCaptureOnly(next()), snapshot, start)
  })
  ctx.on('session/event', (session, event) => {
    if (live.isInternalSession(session.id) || live.isInternalSession(parentOf(ctx, session.id))) return
    capture.recordEvent(session, event)
    if (event.type === 'assistant/message') void primary.sync(session)
  })
  return capture
}

const STATUS_PATH = '/dsh-auto-harness/status'
const CHECK_PATH = '/dsh-auto-harness/check'
const LOCALE_PATH = '/dsh-auto-harness/locale'
const PREPARE_PATH = '/dsh-auto-harness/prepare-session'
const MODELS_PATH = '/dsh-auto-harness/models'
const REPORTS_PATH = '/dsh-auto-harness/reports'
const EXPORT_PATH = '/dsh-auto-harness/export'
const STATUS_FILE = join('dsh-auto-harness', 'status.json')
const REPORTS_FILE = join('dsh-auto-harness', 'reports.json')

function storeOptions(path: string | undefined): { path: string } | undefined {
  return path === undefined ? undefined : { path }
}

function statusFile(ctx: ObserveHost, config: ObservePluginConfig): string | undefined {
  if (config.status !== undefined) return undefined
  if (config.statusPath !== undefined) return config.statusPath.length === 0 ? undefined : config.statusPath
  const dir = profileDir(ctx)
  return dir === undefined ? undefined : join(dir, STATUS_FILE)
}

function reportsFile(ctx: ObserveHost, config: ObservePluginConfig): string | undefined {
  if (config.status !== undefined || config.statusPath !== undefined) return undefined
  const dir = profileDir(ctx)
  return dir === undefined ? undefined : join(dir, REPORTS_FILE)
}

function ownedFile(ctx: ObserveHost, config: ObservePluginConfig): string | undefined {
  if (config.status !== undefined || config.statusPath !== undefined) return undefined
  const dir = profileDir(ctx)
  return dir === undefined ? undefined : join(dir, 'dsh-auto-harness', 'owned-sessions.json')
}

function languageFile(ctx: ObserveHost, config: ObservePluginConfig): string | undefined {
  if (config.status !== undefined || config.statusPath !== undefined) return undefined
  const dir = profileDir(ctx)
  return dir === undefined ? undefined : join(dir, 'dsh-auto-harness', 'report-language.json')
}

function descriptorSession(session: unknown): LiveDescriptorSession | undefined {
  if (typeof session !== 'object' || session === null) return undefined
  return session as LiveDescriptorSession
}

function parentOf(ctx: ObserveHost, sessionId: string | undefined): string | undefined {
  if (sessionId === undefined) return undefined
  try {
    // The web plugin context does not inject `sessions`. Reading it throws.
    const sessions = (ctx as { sessions?: { get?: (id: string) => { header?: { parentSession?: unknown } } | undefined } }).sessions
    if (sessions === undefined || typeof sessions.get !== 'function') return undefined
    const parent = sessions.get(sessionId)?.header?.parentSession
    return typeof parent === 'string' && parent.length > 0 ? parent : undefined
  } catch {
    return undefined
  }
}

function profileDir(ctx: ObserveHost): string | undefined {
  const dir = (ctx as { profileContext?: { dir?: unknown } }).profileContext?.dir
  return typeof dir === 'string' && dir.length > 0 ? dir : undefined
}

function harnessHome(ctx: ObserveHost): string | undefined {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.startsWith('/')) return fromEnv
  const dir = profileDir(ctx)
  if (dir === undefined) return undefined
  const profiles = dirname(dir)
  return basename(profiles) === 'profiles' ? dirname(profiles) : undefined
}

interface ForkableSession {
  header?: { cwd?: unknown }
  readEvents?: () => Promise<readonly StoredEvent[]>
  snapshotEvents?: () => readonly StoredEvent[]
  readonlyView?: () => { fork?: (childId: string, options: { at: number, meta: object }) => Promise<unknown> }
  data?: { fork?: (childId: string, options: { at: number, meta: object }) => Promise<unknown> }
}

/**
 * Context limit of the model already selected for this turn.
 * `llm.resolveModelInfo` reads the adapter's resolved model metadata.
 * The session's current model is left as it is.
 */
async function readContextWindow(
  llm: { resolveModelInfo?: (provider: string, model: string) => Promise<{ context?: { contextWindow?: number } }> },
  provider: string,
  model: string,
): Promise<number | undefined> {
  if (typeof llm.resolveModelInfo !== 'function') return undefined
  try {
    const info = await llm.resolveModelInfo(provider, model)
    const limit = info?.context?.contextWindow
    return typeof limit === 'number' && Number.isInteger(limit) && limit > 0 ? limit : undefined
  } catch {
    return undefined
  }
}

function mountDetection(
  ctx: ObserveHost,
  live: LiveDetection,
  sessionLogs: { read?: (sessionId: string) => SessionLike | undefined },
  reportStore: ReportStore,
  prepareHidden: { current: (sessionId: string) => Promise<void> },
  status: StatusBoard,
  primary: SessionUsage,
): void {
  const host = ctx as CordisHost
  const reports = () => reportStore.list()
  if (typeof host.inject === 'function') {
    host.inject(['llm', 'agents', 'sessions', 'sessionPersistence'], (scope) => {
      const services = scope as CordisHost & {
        llm?: {
          stream?: (request: object) => AsyncIterable<{ type?: unknown, text?: unknown, usage?: unknown }>
          listProviders?: () => readonly { id?: string }[]
          listModels?: (provider: string) => Promise<readonly { id?: string }[]>
          resolveModelInfo?: (provider: string, model: string) => Promise<{ context?: { contextWindow?: number } }>
        }
        agents?: {
          get?: (sessionId: string) => { model?: { current?: () => { provider?: string, model?: string, reasoningEffort?: string } | undefined } } | undefined
          create?: (input: { sessionId: string, meta: { cwd?: string, origin: 'subagent', parentSession: string }, agentOptions: { provider: string, model: string, maxTokens: number, reasoningEffort?: string } }) => Promise<{ agent: { id?: string, followup(message: unknown): void, whenIdle(): Promise<void>, cancel(cause: { kind: 'hook', reason: string }): void, session?: { deriveMessages?: () => readonly { role?: string, content?: unknown }[] } }, dispose(): Promise<void> }>
          createFromData?: (data: unknown, options: { mode: 'create', agentOptions: { provider: string, model: string, maxTokens: number, reasoningEffort?: string }, setup: (scope: unknown, agent: { id?: string }) => Promise<void> }) => Promise<{ agent: { id?: string, followup(message: unknown): void, whenIdle(): Promise<void>, cancel(cause: { kind: 'hook', reason: string }): void, session?: { header?: { origin?: unknown, parentSession?: unknown }, deriveMessages?: () => readonly { role?: string, content?: unknown }[] }, model?: { current?: () => { provider?: string, model?: string } | undefined } }, dispose(): Promise<void> }>
          composeAgent?: (preset: unknown) => Promise<{ setup?: (scope: unknown, agent: { id?: string }) => Promise<void> }>
          presetForObservation?: (session: unknown) => unknown
        }
        sessions?: { get?: (id: string) => ForkableSession | undefined }
      }
      const llm = services.llm
      const agents = services.agents
      const sessions = services.sessions
      const getSession = sessions?.get
      if (sessions !== undefined && typeof getSession === 'function') {
        sessionLogs.read = (sessionId) => {
          try {
            const found = getSession.call(sessions, sessionId)
            return found === undefined ? undefined : found as SessionLike
          } catch {
            return undefined
          }
        }
      }
      const persistence = (services as { sessionPersistence?: DescriptorStore }).sessionPersistence
      const repairHost = (): DescriptorRepairHost => ({
        live: (sessionId) => services.sessions?.get?.(sessionId) as LiveDescriptorSession | undefined,
        ...persistence === undefined ? {} : { store: persistence },
      })
      prepareHidden.current = async (sessionId) => {
        const target = descriptorTargets(reports()).find((item) => item.sessionId === sessionId)
        if (target === undefined) throw new Error('session')
        const status = await repairHarnessDescriptor(repairHost(), target)
        if (status === 'skipped' || status === 'busy') throw new Error('prepare')
      }
      void repairHarnessDescriptors(repairHost(), reports())
      if (llm?.stream === undefined || agents?.create === undefined) return
      const create = agents.create.bind(agents)
      const stream = llm.stream.bind(llm)
      const createFromData = agents.createFromData?.bind(agents)
      primary.price = async (provider, model) => {
        try {
          return priceFromModelInfo(await llm.resolveModelInfo?.(provider, model), { provider, model })
        } catch {
          return priceFromModelInfo(undefined, { provider, model })
        }
      }
      const loaded = services as CordisHost & {
        on(event: 'session/created', listener: (session: SessionLike) => void): () => void
      }
      if (typeof loaded.on === 'function') loaded.on('session/created', session => {
        if (!live.isInternalSession(session.id) && !live.isInternalSession(parentOf(services, session.id))) void primary.sync(session)
      })
      for (const id of new Set([...Object.keys(reportStore.spentBySession()), ...reports().map(row => row.sessionId)])) {
        const session = sessionLogs.read?.(id)
        if (session && !live.isInternalSession(id)) void primary.sync(session)
      }
      live.bind({
        primaryUsage: id => primary.get(id),
        cwdFor: (sessionId) => {
          const cwd = services.sessions?.get?.(sessionId)?.header?.cwd
          return typeof cwd === 'string' ? cwd : undefined
        },
        createAgent: async (input) => {
          const handle = await create(inspectorCreateOptions(input))
          appendLiveDescriptor(descriptorSession(handle.agent.session), 'check')
          return handle
        },
        loadStored: async (sessionId) => {
          const logged = sessionLogs.read?.(sessionId)
          if (logged) await primary.sync(logged)
          return loadStoredSession(services.sessions?.get?.(sessionId), services.agents?.get?.(sessionId),
            sessionId, status.latestPrefixBytes(sessionId))
        },
        contextWindow: (provider, model) => readContextWindow(llm, provider, model),
        modelPrice: primary.price,
        ...createFromData === undefined ? {} : {
          readParentEvents: (parentSessionId) => parentEvents(services, parentSessionId),
          forkSession: (request) => openProbeFork({
            readEvents: (parentSessionId) => parentEvents(services, parentSessionId),
            forkData: async (parentSessionId, childSessionId, at, meta) => {
              const session = services.sessions?.get?.(parentSessionId)
              const view = session?.readonlyView?.() ?? session?.data
              if (view === undefined || typeof view.fork !== 'function') throw new Error('session fork is unavailable')
              return view.fork(childSessionId, { at, meta })
            },
            createFromData: createFromData as ProbeForkHost['createFromData'],
            mountPreset: async (parentSessionId) => {
              if (typeof agents.composeAgent !== 'function') return undefined
              try {
                const session = services.sessions?.get?.(parentSessionId)
                const preset = typeof agents.presetForObservation === 'function' ? agents.presetForObservation(session) : undefined
                const composition = await agents.composeAgent(preset)
                return typeof composition?.setup === 'function' ? composition.setup : undefined
              } catch {
                return undefined
              }
            },
            noteInternal: (sessionId) => { live.claimHidden('probe', sessionId) },
            track: (sessionId, agent) => { live.trackProbe(sessionId, agent) },
            takeUsage: (sessionId) => live.takeProbeUsage(sessionId),
          }, request),
        },
        stream,
        listModels: async () => {
          const routes: string[] = []
          const providers = llm.listProviders?.() ?? []
          for (const provider of providers) {
            const id = provider.id
            if (id === undefined || id.length === 0 || llm.listModels === undefined) continue
            const models = await llm.listModels(id)
            for (const model of models) {
              if (model.id !== undefined && model.id.length > 0) routes.push(`${id}/${model.id}`)
            }
          }
          return routes
        },
      })
    })
  }
  const guarded = ctx as ObserveHost & {
    on(event: 'tools/pre-execute', listener: (
      exec: { agent?: { id?: string } },
      next: () => Promise<{ kind: string }>,
    ) => Promise<{ kind: string, reason?: string }>): () => void
  }
  try {
    guarded.on('tools/pre-execute', (exec, next) => {
      const id = exec.agent?.id
      if (typeof id === 'string' && live.isInternalSession(id)) {
        live.cancelInspector(id)
        return Promise.resolve({ kind: 'deny', reason: 'This detection session answers in text and does not run tools.' })
      }
      return next()
    })
  } catch {
    // A host without the tool pipeline has no inspector tool to deny.
  }
}

async function loadStoredSession(
  session: ForkableSession | undefined,
  agent: { model?: { current?: () => { provider?: string, model?: string, reasoningEffort?: string } | undefined } } | undefined,
  sessionId: string,
  prefixBytesHint?: number,
): Promise<{ snapshot: ReturnType<typeof snapshotFromStoredContext>, contextTokens: number } | undefined> {
  if (session === undefined) return undefined
  const events = await readStoredEvents(session)
  if (events === undefined) return undefined
  const model = currentModel(agent)
  try {
    const snapshot = snapshotFromStoredContext({
      sessionId,
      events,
      capturedAt: new Date().toISOString(),
      ...model === undefined ? {} : { model },
    })
    return { snapshot, contextTokens: storedContextTokens(events, prefixBytesHint) }
  } catch {
    return undefined
  }
}

async function parentEvents(
  services: { sessions?: { get?: (id: string) => ForkableSession | undefined } },
  parentSessionId: string,
): Promise<readonly StoredEvent[]> {
  const session = services.sessions?.get?.(parentSessionId)
  if (session === undefined) throw new Error('parent session is not loaded')
  const events = await readStoredEvents(session)
  if (events === undefined) throw new Error('parent session has no event log')
  return events
}

async function readStoredEvents(session: ForkableSession): Promise<readonly StoredEvent[] | undefined> {
  try {
    if (typeof session.readEvents === 'function') return await session.readEvents()
    if (typeof session.snapshotEvents === 'function') return session.snapshotEvents()
  } catch {
    return undefined
  }
  return undefined
}

/** Read the model the session already has. This does not change the selection. */
function currentModel(agent: { model?: { current?: () => { provider?: string, model?: string, reasoningEffort?: string } | undefined } } | undefined): StoredModel | undefined {
  const current = agent?.model?.current?.()
  if (typeof current?.provider !== 'string' || current.provider.length === 0) return undefined
  if (typeof current.model !== 'string' || current.model.length === 0) return undefined
  const model: StoredModel = { provider: current.provider, model: current.model }
  if (typeof current.reasoningEffort === 'string' && current.reasoningEffort.length > 0) model.reasoningEffort = current.reasoningEffort
  return model
}

function mountStatus(
  ctx: ObserveHost,
  status: StatusBoard,
  settings: () => StatusSettings,
  persistence?: {
    reportsError: () => string | undefined
    spentBySession: () => Record<string, number>
    primary: SessionUsage
    reports: ReportStore
    live: LiveDetection
  },
  detection?: {
    reports: () => DetectionReport[]
    models: () => Promise<string[]>
    detect: (sessionId?: string) => Promise<DetectionReport | undefined>
    prepare?: (sessionId: string) => Promise<void>
    rememberLocale?: (locale: unknown) => void
    reportLocale?: () => string
  },
): void {
  const host = ctx as CordisHost
  if (typeof host.inject !== 'function') return
  host.inject(['webServer'], (scope) => {
    const server = scope.webServer
    if (server === undefined || typeof scope.effect !== 'function') return
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    const statusDocument = () => {
      const current = settings()
      const reports = detection?.reports() ?? []
      const view = status.snapshot(current)
      return {
        ...view,
        reports,
        reportLocale: detection?.reportLocale?.() ?? 'en',
        reportsError: persistence?.reportsError() ?? null,
        sessions: sessionCostStatuses({
          cap: current.extraCostCap,
          reports,
          ticks: view.ticks,
          ...persistence === undefined ? {} : {
            spentBySession: persistence.spentBySession(),
            primaryBySession: persistence.primary.all(),
            detectionUsage: (id: string) => persistence.reports.detectionUsage(id),
          },
        }).map(row => ({
          ...row,
          automatic: persistence?.live.automaticStatus(row.sessionId),
          counts: persistence?.reports.counts(row.sessionId),
        })),
      }
    }
    scope.effect(() => server.register({
      kind: 'exact',
      path: STATUS_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        const body = JSON.stringify(statusDocument())
        res.writeHead(200, headers)
        res.end(req.method === 'HEAD' ? undefined : body)
      },
    }))
    scope.effect(() => server.register({
      kind: 'exact',
      path: MODELS_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        return Promise.resolve(detection?.models() ?? []).then((models) => {
          const body = JSON.stringify({ models })
          res.writeHead(200, headers)
          res.end(req.method === 'HEAD' ? undefined : body)
        }).catch(() => {
          if (res.headersSent === true) return
          res.writeHead(200, headers)
          res.end('{"models":[]}')
        })
      },
    }))
    scope.effect(() => server.register({
      kind: 'exact',
      path: REPORTS_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        const body = JSON.stringify({ reports: detection?.reports() ?? [] })
        res.writeHead(200, headers)
        res.end(req.method === 'HEAD' ? undefined : body)
      },
    }))
    scope.effect(() => server.register({
      kind: 'exact',
      path: EXPORT_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        const url = new URL(req.url ?? '/', 'http://127.0.0.1')
        const reportNumber = url.searchParams.get('report') ?? ''
        const sessionId = url.searchParams.get('session') ?? ''
        const report = (detection?.reports() ?? []).find((item) => (
          item.reportNumber === reportNumber && (sessionId.length === 0 || item.sessionId === sessionId)
        ))
        if (report === undefined) {
          res.writeHead(404, headers)
          res.end('{"error":"report"}')
          return
        }
        const home = harnessHome(ctx)
        const document = roundDocument(report, (id) => home === undefined ? undefined : readSessionTranscript(home, id))
        const safeNumber = report.reportNumber.replace(/[^0-9A-Za-z_-]/g, '')
        const body = JSON.stringify(document, null, 2)
        res.writeHead(200, {
          ...headers,
          'content-disposition': `attachment; filename="check-${safeNumber}.json"`,
        })
        res.end(req.method === 'HEAD' ? undefined : body)
      },
    }))
    scope.effect(() => server.register({
      kind: 'exact',
      path: PREPARE_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        return readCheckBody(req).then((limited) => {
          if (!limited.ok) {
            res.writeHead(400, headers)
            res.end('{"error":"body"}')
            return
          }
          let parsed: unknown
          try {
            parsed = limited.text.length === 0 ? undefined : JSON.parse(limited.text) as unknown
          } catch {
            res.writeHead(400, headers)
            res.end('{"error":"body"}')
            return
          }
          const target = checkSessionId(parsed)
          const sessionId = target.ok ? target.target.sessionId : undefined
          if (!target.ok || sessionId === undefined) {
            res.writeHead(400, headers)
            res.end('{"error":"session"}')
            return
          }
          const prepare = detection?.prepare
          if (prepare === undefined) {
            res.writeHead(500, headers)
            res.end('{"error":"prepare"}')
            return
          }
          return prepare(sessionId).then(() => {
            res.writeHead(200, headers)
            res.end('{"ok":true}')
          }).catch((error: unknown) => {
            if (res.headersSent === true) return
            const missing = error instanceof Error && error.message === 'session'
            res.writeHead(missing ? 404 : 500, headers)
            res.end(missing ? '{"error":"session"}' : '{"error":"prepare"}')
          })
        }).catch(() => {
          if (res.headersSent === true) return
          res.writeHead(500, headers)
          res.end('{"error":"prepare"}')
        })
      },
    }))
    scope.effect(() => server.register({
      kind: 'exact',
      path: LOCALE_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        return readCheckBody(req).then((limited) => {
          if (!limited.ok) {
            res.writeHead(400, headers)
            res.end('{"error":"body"}')
            return
          }
          let parsed: unknown
          if (limited.text.length === 0) parsed = undefined
          else {
            try {
              parsed = JSON.parse(limited.text) as unknown
            } catch {
              res.writeHead(400, headers)
              res.end('{"error":"body"}')
              return
            }
          }
          if (parsed !== undefined && (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))) {
            res.writeHead(400, headers)
            res.end('{"error":"body"}')
            return
          }
          detection?.rememberLocale?.(localeFromBody(parsed))
          res.writeHead(200, headers)
          res.end(JSON.stringify({ ok: true, locale: detection?.reportLocale?.() ?? 'en' }))
        }).catch(() => {
          if (res.headersSent === true) return
          res.writeHead(500, headers)
          res.end('{"error":"locale"}')
        })
      },
    }))
    scope.effect(() => server.register({
      kind: 'exact',
      path: CHECK_PATH,
      auth: 'required',
      handler: (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, headers)
          res.end('{"error":"method"}')
          return
        }
        return readCheckBody(req).then((limited) => {
          if (!limited.ok) {
            res.writeHead(400, headers)
            res.end('{"error":"body"}')
            return
          }
          let parsed: unknown
          if (limited.text.length === 0) parsed = undefined
          else {
            try {
              parsed = JSON.parse(limited.text) as unknown
            } catch {
              res.writeHead(400, headers)
              res.end('{"error":"body"}')
              return
            }
          }
          const target = checkSessionId(parsed)
          if (!target.ok) {
            res.writeHead(400, headers)
            res.end('{"error":"session"}')
            return
          }
          const sessionId = target.target.sessionId
          detection?.rememberLocale?.(localeFromBody(parsed))
          return Promise.resolve().then(async () => {
            let report: DetectionReport | undefined
            let reportError: string | undefined
            if (detection !== undefined) {
              try {
                report = await detection.detect(sessionId)
              } catch (error) {
                reportError = error instanceof DetectionError ? error.code : 'inspector'
              }
            } else reportError = 'inspector'
            const payload = JSON.stringify({
              ...statusDocument(),
              sessionId: sessionId ?? null,
              ...report === undefined ? {} : { report },
              ...reportError === undefined ? {} : { reportError },
            })
            res.writeHead(200, headers)
            res.end(payload)
          }).catch(() => {
            if (res.headersSent === true) return
            res.writeHead(500, headers)
            res.end('{"error":"check"}')
          })
        }).catch(() => {
          if (res.headersSent === true) return
          res.writeHead(500, headers)
          res.end('{"error":"check"}')
        })
      },
    }))
  })
  const fiber = host.fiber
  if (fiber === undefined) return
  host.inject(['settings'], (scope) => {
    const settingsService = scope.settings
    if (settingsService === undefined || typeof scope.effect !== 'function') return
    scope.effect(() => settingsService.configure({ auto: false }, fiber))
  })
}

/** V0.1 observe probes replay the captured snapshot. Fork is not this path. */
export function defaultObserveMode(): 'replay' {
  return 'replay'
}

export async function runDefaultObserveProbe(input: {
  capture: ObserveCapture
  runner: ProbeRunner
  runId: string
  capturedAt: string
  script?: ProbeRequest['script']
}): Promise<ProbeResult> {
  const baseline = input.capture.latest()
  if (baseline === undefined) throw new Error('observe probe needs a captured snapshot')
  return input.runner.run({
    runId: input.runId,
    baseline,
    mode: defaultObserveMode(),
    capturedAt: input.capturedAt,
    ...input.script === undefined ? {} : { script: input.script },
  })
}
