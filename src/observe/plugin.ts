import { join } from 'node:path'
import type { ProbeRequest } from '../contracts/probe.ts'
import type { ProbeResult } from '../contracts/runner.ts'
import type { ProbeRunner } from '../probeRunner/runner.ts'
import { DEFAULT_CONTEXT_TOKEN_INTERVAL, resolveHarnessConfig, type HarnessConfig } from '../config.ts'
import { checkSessionId, readCheckBody } from '../settings/checkTarget.ts'
import { StatusBoard, type StatusSettings } from '../settings/status.ts'
import { fixedProbePolicy, type FixedRuleToggles, type FixedTriggerToggles } from '../settings/fixedProbes.ts'
import { harnessForSurface, panelPlacementOf, readSetting, surfaceOf, type PanelPlacement, type SettingSource, type SurfaceMode } from '../settings/surface.ts'
import { ObserveCapture, type ObserveCaptureOptions } from './capture.ts'
import { HarnessRuntime, type HarnessNotice } from './runtime.ts'
import type { ObserveHost } from './types.ts'

export const name = 'dsh-auto-harness-observe'

interface StatusRequest {
  method?: string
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
 * Standalone Cordis plugin. Registers `llm/stream` and `session/event` only.
 * It does not register a tool, does not call `tools.execute`, and does not
 * append `tool/call`. Scheduler and intervention decisions stay off the primary transcript.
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
  const runtime = new HarnessRuntime(traced === undefined ? runtimeOptions : { ...runtimeOptions, tracePath: traced })
  mountReminder(ctx, () => runtime.reminderText())
  mountStatus(
    ctx,
    status,
    () => ({
      ...surfaceOf(currentHarness(config)),
      panelPlacement: panelPlacementOf(readSetting(config.panelPlacement, 'session-tab')),
    }),
    (sessionId) => runtime.replayManual(sessionId),
    (sessionId) => { runtime.armManual(sessionId) },
  )
  ctx.on('llm/stream', (request, next) => {
    const start = capture.telemetry().length
    const snapshot = capture.recordRequest(request)
    const written = runtime.prepare(request)
    if (!written.injected) runtime.acceptPrompt(snapshot.systemPrompt)
    return runtime.follow(capture.forwardCaptureOnly(next()), snapshot, start)
  })
  ctx.on('session/event', (session, event) => {
    capture.recordEvent(session, event)
  })
  return capture
}

function mountReminder(ctx: ObserveHost, text: () => string): void {
  const host = ctx as ObserveHost & {
    inject?: (deps: readonly string[], callback: (scope: {
      systemPrompt?: {
        section(section: { name: string, order: number, interpolate: false, text: () => string }): () => void
      }
    }) => void) => unknown
  }
  if (typeof host.inject !== 'function') return
  host.inject(['systemPrompt'], (scope) => {
    scope.systemPrompt?.section({
      name: 'dsh-auto-harness:reminder',
      order: 10_300,
      interpolate: false,
      text,
    })
  })
}

const STATUS_PATH = '/dsh-auto-harness/status'
const CHECK_PATH = '/dsh-auto-harness/check'
const STATUS_FILE = join('dsh-auto-harness', 'status.json')

function storeOptions(path: string | undefined): { path: string } | undefined {
  return path === undefined ? undefined : { path }
}

function statusFile(ctx: ObserveHost, config: ObservePluginConfig): string | undefined {
  if (config.status !== undefined) return undefined
  if (config.statusPath !== undefined) return config.statusPath.length === 0 ? undefined : config.statusPath
  const dir = (ctx as { profileContext?: { dir?: unknown } }).profileContext?.dir
  return typeof dir === 'string' && dir.length > 0 ? join(dir, STATUS_FILE) : undefined
}

function mountStatus(
  ctx: ObserveHost,
  status: StatusBoard,
  settings: () => StatusSettings,
  replay: (sessionId?: string) => Promise<boolean>,
  arm: (sessionId?: string) => void,
): void {
  const host = ctx as CordisHost
  if (typeof host.inject !== 'function') return
  host.inject(['webServer'], (scope) => {
    const server = scope.webServer
    if (server === undefined || typeof scope.effect !== 'function') return
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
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
        const body = JSON.stringify(status.snapshot(settings()))
        res.writeHead(200, headers)
        res.end(req.method === 'HEAD' ? undefined : body)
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
          return replay(sessionId).then((ran) => {
            if (!ran) arm(sessionId)
            const payload = JSON.stringify({
              ...status.snapshot(settings()),
              armed: !ran,
              sessionId: sessionId ?? null,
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
