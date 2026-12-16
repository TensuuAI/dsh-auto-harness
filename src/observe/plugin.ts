import type { ProbeRequest } from '../contracts/probe.ts'
import type { ProbeResult } from '../contracts/runner.ts'
import type { ProbeRunner } from '../probeRunner/runner.ts'
import { resolveHarnessConfig, type HarnessConfig } from '../config.ts'
import { ObserveCapture, type ObserveCaptureOptions } from './capture.ts'
import { HarnessRuntime, type HarnessNotice } from './runtime.ts'
import type { ObserveHost } from './types.ts'

export const name = 'dsh-auto-harness-observe'

export interface ObservePluginConfig {
  runId?: string
  now?: () => string
  harness?: HarnessConfig
  cooldownMs?: number
  sample?: () => number
  clock?: () => number
  maxReminders?: number
  reminderWindowMs?: number
  onNotice?: (notice: HarnessNotice) => void
  tracePath?: string
}

function pluginHarness(config: ObservePluginConfig): HarnessConfig {
  if (config.harness !== undefined) return config.harness
  return resolveHarnessConfig({
    enabled: true,
    inspectorModel: { provider: 'unset', model: 'unset' },
    runningMode: 'observe',
    adaptiveLearning: true,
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
  const runtimeOptions = {
    capture,
    config: pluginHarness(config),
    cooldownMs: config.cooldownMs ?? 60_000,
    sample: config.sample ?? (() => 0.99),
    clock: config.clock ?? (() => Date.now()),
    maxReminders: config.maxReminders ?? 3,
    reminderWindowMs: config.reminderWindowMs ?? 600_000,
    ...config.onNotice === undefined ? {} : { onNotice: config.onNotice },
  }
  const traced = tracePath(config)
  const runtime = new HarnessRuntime(traced === undefined ? runtimeOptions : { ...runtimeOptions, tracePath: traced })
  ctx.on('llm/stream', (request, next) => {
    const start = capture.telemetry().length
    const snapshot = capture.recordRequest(request)
    return runtime.follow(capture.forwardCaptureOnly(next()), snapshot, start)
  })
  ctx.on('session/event', (session, event) => {
    capture.recordEvent(session, event)
  })
  return capture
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
