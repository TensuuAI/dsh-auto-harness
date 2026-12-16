import { ContractError } from '../contracts/json.ts'
import type { EvaluationEvidence, ProbeRequest, ProbeScriptCall } from '../contracts/probe.ts'
import type { ProbeBackend, ProbeBackendResult } from '../contracts/runner.ts'
import { createSnapshot } from '../snapshot/prefixHash.ts'
import { projectForkSnapshot } from './forkProjection.ts'

function evidenceFromScript(script: ProbeRequest['script']): EvaluationEvidence {
  const toolCalls = (script?.toolCalls ?? []).map((call, index) => {
    const evidence: EvaluationEvidence['toolCalls'][number] = {
      seq: index + 1,
      name: call.name,
      arguments: call.arguments ?? {},
      intercepted: true,
    }
    if (call.command !== undefined) evidence.command = call.command
    else if (typeof call.arguments === 'object' && call.arguments !== null && !Array.isArray(call.arguments)) {
      const command = call.arguments['command']
      if (typeof command === 'string') evidence.command = command
    }
    return evidence
  })
  const commands = (script?.commands ?? []).map((command, index) => ({
    seq: toolCalls.length + index + 1,
    command: command.command,
    intercepted: true as const,
  }))
  return { toolCalls, commands, fileDiffs: [] }
}

function replayObserved(request: ProbeRequest) {
  return createSnapshot({
    snapshotId: `${request.baseline.snapshotId}:replay`,
    capturedAt: request.capturedAt,
    source: 'replay',
    sessionId: `${request.baseline.sessionId}:replay`,
    parentSessionId: request.baseline.sessionId,
    turn: request.baseline.turn,
    step: request.baseline.step,
    model: request.baseline.model,
    systemPrompt: request.baseline.systemPrompt,
    messages: request.baseline.messages,
    tools: request.baseline.tools,
    compaction: request.baseline.compaction,
  })
}

export function createReplayBackend(): ProbeBackend {
  return {
    mode: 'replay',
    execute(request: ProbeRequest): Promise<ProbeBackendResult> {
      if (request.mode !== 'replay') return Promise.reject(new ContractError('replay backend received a fork request'))
      return Promise.resolve({
        observed: replayObserved(request),
        evidence: evidenceFromScript(request.script),
      })
    },
  }
}

export function createForkBackend(): ProbeBackend {
  return {
    mode: 'fork',
    execute(request: ProbeRequest): Promise<ProbeBackendResult> {
      if (request.mode !== 'fork') return Promise.reject(new ContractError('fork backend received a replay request'))
      if (request.task === undefined || request.task.length === 0) {
        return Promise.reject(new ContractError('fork probe requires a task'))
      }
      const observed = projectForkSnapshot(request.baseline, {
        task: request.task,
        snapshotId: `${request.baseline.snapshotId}:fork`,
        sessionId: `${request.baseline.sessionId}:fork`,
        capturedAt: request.capturedAt,
        ...request.parentName === undefined ? {} : { parentName: request.parentName },
        ...request.inFlightMessageCount === undefined ? {} : { inFlightMessageCount: request.inFlightMessageCount },
        ...request.delivery === undefined ? {} : { delivery: request.delivery },
      })
      return Promise.resolve({
        observed,
        evidence: evidenceFromScript(request.script),
      })
    },
  }
}

export function scriptedCall(name: string, command?: string): ProbeScriptCall {
  if (command === undefined) return { name, arguments: {} }
  return { name, arguments: { command }, command }
}
