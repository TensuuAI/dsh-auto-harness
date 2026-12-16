import type { ProbeRequest } from '../contracts/probe.ts'
import type { ProbeResult } from '../contracts/runner.ts'
import type { ProbeRunner } from '../probeRunner/runner.ts'
import { ObserveCapture, type ObserveCaptureOptions } from './capture.ts'
import type { ObserveHost } from './types.ts'

export const name = 'dsh-auto-harness-observe'

export interface ObservePluginConfig {
  runId?: string
  now?: () => string
}

/**
 * Standalone Cordis plugin. Registers `llm/stream` and `session/event` only.
 * It does not register a tool, does not call `tools.execute`, and does not
 * append `tool/call`.
 */
export function apply(ctx: ObserveHost, config: ObservePluginConfig = {}): ObserveCapture {
  const options: ObserveCaptureOptions = {
    runId: config.runId ?? 'observe',
    ...config.now === undefined ? {} : { now: config.now },
  }
  const capture = new ObserveCapture(options)
  ctx.on('llm/stream', (request, next) => {
    capture.recordRequest(request)
    return capture.forwardCaptureOnly(next())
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
