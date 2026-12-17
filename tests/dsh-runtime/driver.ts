/**
 * Boot the shipped DSH headless profile, mount dsh-auto-harness, and run one
 * primary turn, one seeded fork, and one native inspector session.
 * Prints a single JSON report on stdout. Diagnostics go to stderr.
 */
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { runFixtureTurn } from '@deepseek-ai/dsh-loader-smoke'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionLogOffset, type SessionEvent, type SessionId } from '@deepseek-ai/dsh-session'
import { bootProductionProfile } from '../../../dsh/packages/test-support/loader-smoke/tests/fixtures/production-profile.ts'
import { apply } from '../../src/observe/plugin.ts'
import { measureForkPrefix } from '../../src/observe/forkMeasure.ts'
import { parseTelemetry, serializeTelemetry } from '../../src/telemetry/jsonl.ts'

const PRIMARY_TOKEN = 'PRIMARY_TASK_TOKEN_9f3a'
const RULE_TOKEN = 'INSPECTOR_RULE_TOKEN'
const PROVIDER = 'harness-local'
const MODEL = 'harness-local'
const INSPECTOR_MODEL = 'inspector-model-b'

interface HarnessFlags {
  __harnessProbeExecutions?: number
  __harnessRequestFrozen?: boolean
  __harnessMessagesFrozen?: boolean
  __harnessFinish?: { type: 'finish'; reason: { kind: string } }
}

function flags(): HarnessFlags {
  return globalThis as HarnessFlags
}

function preview(detail: string): string {
  return detail.length > 240 ? `${detail.slice(0, 240)}…` : detail
}

function eventBlob(events: readonly { type: string }[]): string {
  return JSON.stringify(events)
}

async function main(): Promise<void> {
  const project = process.argv[2]
  if (project === undefined || project.length === 0) {
    throw new Error('driver expected the project directory')
  }
  process.chdir(project)
  mkdirSync('.dsh-home', { recursive: true })
  mkdirSync('.agents-home', { recursive: true })
  mkdirSync('.sessions', { recursive: true })

  const liveKeyNames = [
    'DEEPSEEK_API_KEY',
    'DEEPSEEK_API_TOKEN',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'DSH_DEEPSEEK_API_KEY',
    'DEEPSEEK_API_KEYS',
  ]
  const liveProviderKeyPresent = liveKeyNames.some((name) => {
    const value = process.env[name]
    return value !== undefined && value.length > 0
  })

  const agentErrors: string[] = []
  const ctx = await bootProductionProfile({
    binName: 'dsh-auto-harness-runtime',
    profile: 'headless',
    overlayPaths: [fileURLToPath(new URL('./overlay.patch.yml', import.meta.url))],
  })
  let report: { ok: true } & Record<string, unknown> | undefined
  try {
    ctx.on('agent/error', ({ error }) => {
      agentErrors.push(error instanceof Error ? error.message : String(error))
    })
    const capture = apply(ctx, { runId: 'dsh-runtime' })
    const primaryTurn = await runFixtureTurn(ctx, {
      task: `EMIT_TOOL ${PRIMARY_TOKEN}`,
    })
    if (agentErrors.length > 0) {
      throw new Error(`primary turn agent/error: ${agentErrors.join(' | ')}`)
    }

    const parent = ctx.get('agents')?.list().find((agent) => agent.session.id === primaryTurn.sessionId)
    if (parent === undefined) throw new Error('primary agent disappeared after the turn')
    const parentEvents = parent.session.snapshotEvents()
    const parentToolCalls = parentEvents.filter((event) => event.type === 'tool/call')
    const parentSnapshot = capture.snapshotLog().find((snapshot) => (
      snapshot.sessionId === parent.session.id
      && snapshot.tools.some((tool) => tool.name === 'probe_tool')
    ))
    if (parentSnapshot === undefined) throw new Error('primary llm/stream did not produce an InferenceSnapshot')

    const state = flags()
    const probeExecutions = state.__harnessProbeExecutions ?? 0
    if (probeExecutions !== 1) throw new Error(`probe_tool executed ${String(probeExecutions)} times`)
    if (parentToolCalls.length !== 1) throw new Error(`parent session tool/call count is ${String(parentToolCalls.length)}`)
    if (state.__harnessFinish?.reason.kind !== 'tool-calls') {
      throw new Error('the parent stream replaced the original tool-calls finish chunk')
    }
    if (state.__harnessRequestFrozen !== true || state.__harnessMessagesFrozen !== true) {
      throw new Error('llm/stream did not receive a frozen GenerateOptions')
    }
    if (!parentEvents.some((event) => event.type === 'turn/end')) {
      throw new Error(`primary session has no turn/end (${parentEvents.map((event) => event.type).join(',')})`)
    }
    if (!primaryTurn.output.includes('ack-local-adapter')) {
      throw new Error(`primary assistant text missing the local adapter reply: ${primaryTurn.output}`)
    }

    const parentEventCount = parentEvents.length
    const measurement = await measureForkPrefix({
      parent: parentSnapshot,
      events: parentEvents,
      capture,
      factory: {
        async create(options) {
          const sessionId = brandString<SessionId>(options.sessionId)
          const handle = await ctx.agents.create({
            sessionId,
            seed: options.seed as SessionEvent[],
            inheritedEventCount: SessionLogOffset(options.inheritedEventCount),
            meta: { isSeeded: true, cwd: project },
            parentSource: {
              sessionId: brandString<SessionId>(options.parentSource.sessionId),
              endSeq: SessionLogOffset(options.parentSource.endSeq),
            },
            agentOptions: { provider: PROVIDER, model: MODEL },
          })
          const child: Agent = handle.agent
          child.followup(createUserMessage({
            content: [{ type: 'text', text: 'FORK_PROBE' }],
            source: { kind: 'user' },
          }))
          await child.whenIdle()
          const snapshot = capture.snapshotLog().findLast((item) => item.sessionId === child.session.id)
          if (snapshot === undefined) throw new Error('fork child llm/stream produced no snapshot')
          return { sessionId: child.session.id, snapshot }
        },
      },
    })
    if (agentErrors.length > 0) {
      throw new Error(`fork turn agent/error: ${agentErrors.join(' | ')}`)
    }
    const parentAfterFork = parent.session.snapshotEvents()
    const parentGrew = parentAfterFork.slice(parentEventCount).map((event) => event.type)
    if (parentGrew.includes('tool/call') || parentGrew.includes('subagent/catalog')) {
      throw new Error(`fork wrote onto the parent session: ${parentGrew.join(',')}`)
    }

    const inspectorId = brandString<SessionId>(`harness-inspector-${crypto.randomUUID()}`)
    const inspectorHandle = await ctx.agents.create({
      sessionId: inspectorId,
      meta: { cwd: project },
      agentOptions: { provider: PROVIDER, model: INSPECTOR_MODEL },
    })
    const inspector = inspectorHandle.agent
    inspector.followup(createUserMessage({
      content: [{ type: 'text', text: 'INSPECTOR_PING' }],
      source: { kind: 'user' },
    }))
    await inspector.whenIdle()
    if (agentErrors.length > 0) {
      throw new Error(`inspector turn agent/error: ${agentErrors.join(' | ')}`)
    }
    const inspectorEvents = inspector.session.snapshotEvents()
    const inspectorSnapshot = capture.snapshotLog().findLast((item) => item.sessionId === inspector.session.id)
    const inspectorText = `${eventBlob(inspectorEvents)}\n${JSON.stringify(inspectorSnapshot ?? null)}`
    const header = inspector.session.header
    const rulePresent = inspectorText.includes(RULE_TOKEN)
    const primaryLeaked = inspectorText.includes(PRIMARY_TOKEN)
    if (!rulePresent) {
      throw new Error(`inspector session did not receive ${RULE_TOKEN} from agent-instructions`)
    }
    if (primaryLeaked) throw new Error('inspector session contains the primary task token')
    if (header.isSeeded !== false) throw new Error('inspector session was seeded')
    if (header.parentSession !== undefined) throw new Error('inspector session has parentSession')
    if (header.origin !== undefined) throw new Error(`inspector origin is ${header.origin}`)
    if (inspectorSnapshot?.model.model !== INSPECTOR_MODEL) {
      throw new Error(`inspector model is ${inspectorSnapshot?.model.model ?? 'missing'}`)
    }
    if ((flags().__harnessProbeExecutions ?? 0) !== 1) {
      throw new Error('probe_tool ran again during fork or inspector')
    }
    const telemetryText = serializeTelemetry(capture.telemetry())
    const telemetry = parseTelemetry(telemetryText)
    if (!telemetry.some((row) => row.type === 'snapshot' && row.v === 1)) {
      throw new Error('JSONL telemetry has no v1 snapshot row')
    }
    if (!telemetryText.endsWith('\n') || telemetryText.includes('\n\n')) {
      throw new Error('JSONL telemetry is not one object per line')
    }

    const fidelity = measurement.fidelity
    report = {
      ok: true,
      llm: {
        mode: 'local-llm-runtime-adapter',
        provider: PROVIDER,
        liveProviderKeyPresent,
      },
      primary: {
        sessionId: parent.session.id,
        output: primaryTurn.output,
        snapshotId: parentSnapshot.snapshotId,
        schemaVersion: parentSnapshot.schemaVersion,
        turn: parentSnapshot.turn,
        step: parentSnapshot.step,
        toolCount: parentSnapshot.tools.length,
        probeToolSchema: parentSnapshot.tools.some((tool) => tool.name === 'probe_tool'),
        messageCount: parentSnapshot.messages.length,
        requestFrozen: state.__harnessRequestFrozen === true,
        messagesFrozen: state.__harnessMessagesFrozen === true,
        originalFinishKind: state.__harnessFinish?.reason.kind ?? null,
        probeExecutions: flags().__harnessProbeExecutions ?? 0,
        toolCallEvents: parentToolCalls.length,
        eventTypes: parentEvents.map((event) => event.type),
      },
      telemetry: {
        rows: telemetry.map((row) => row.type),
        versions: [...new Set(telemetry.map((row) => row.v))],
      },
      fork: {
        label: measurement.label,
        inputEqual: measurement.inputEqual,
        childSessionId: measurement.childSessionId,
        parentEventsAppended: parentGrew,
        ok: fidelity.ok,
        extendsPrefix: fidelity.extendsPrefix,
        prefixHashEqual: fidelity.prefixHashEqual,
        storedHashesMatch: fidelity.storedHashesMatch,
        modelMatch: fidelity.modelMatch,
        systemPromptMatch: fidelity.systemPromptMatch,
        toolsMatch: fidelity.toolsMatch,
        compactionMatch: fidelity.compactionMatch,
        sharedMessageCount: fidelity.sharedMessageCount,
        appendedMessageCount: fidelity.appendedMessageCount,
        mismatchPaths: fidelity.mismatches.map((mismatch) => mismatch.path),
        drift: measurement.drift.map((mismatch) => ({
          path: mismatch.path,
          detail: preview(mismatch.detail),
        })),
      },
      inspector: {
        sessionId: inspector.session.id,
        model: inspectorSnapshot.model.model,
        isSeeded: header.isSeeded,
        parentSession: header.parentSession ?? null,
        origin: header.origin ?? null,
        rulePresent,
        primaryLeaked,
        eventTypes: inspectorEvents.map((event) => event.type),
      },
    }
  } finally {
    await ctx.fiber.dispose()
  }
  process.stdout.write(`${JSON.stringify(report)}\n`)
}

try {
  await main()
} catch (error: unknown) {
  const message = error instanceof Error ? error.stack ?? error.message : String(error)
  process.stderr.write(`${message}\n`)
  process.stdout.write(`${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) })}\n`)
  process.exitCode = 1
}
