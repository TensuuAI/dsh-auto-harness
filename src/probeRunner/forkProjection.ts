import type { InferenceSnapshot, SnapshotDraft } from '../contracts/snapshot.ts'
import { ContractError } from '../contracts/json.ts'
import { createSnapshot } from '../snapshot/prefixHash.ts'
import { FORK_RESULT_DELIVERY_GUIDANCE, forkRelayPrefix, type ForkProjectionOptions } from './forkText.ts'

/**
 * Deterministic model of the audited in-process fork seed.
 * It keeps model, system prompt, tools, and compaction, drops the in-flight
 * tail, and appends the relay task. It does not re-compact and it does not
 * add `structured_output`. Live runtime-context snapshots are a separate
 * capture-time fact; this projection does not invent one.
 */
export function projectForkSnapshot(parent: InferenceSnapshot, options: ForkProjectionOptions): InferenceSnapshot {
  if (options.task.length === 0) throw new ContractError('fork task must be non-empty')
  const inFlight = options.inFlightMessageCount ?? 0
  if (!Number.isSafeInteger(inFlight) || inFlight < 0 || inFlight > parent.messages.length) {
    throw new ContractError('inFlightMessageCount is outside the parent transcript')
  }
  const parentName = options.parentName ?? 'lead'
  const delivery = options.delivery ?? 'parent'
  const blocks = [
    forkRelayPrefix(parentName),
    options.task,
    ...delivery === 'parent' ? [FORK_RESULT_DELIVERY_GUIDANCE] : [],
  ]
  const content = blocks.join('\n')
  const draft: SnapshotDraft = {
    snapshotId: options.snapshotId,
    capturedAt: options.capturedAt,
    source: 'fork-child',
    sessionId: options.sessionId,
    parentSessionId: parent.sessionId,
    turn: options.turn ?? 1,
    step: options.step ?? 1,
    model: parent.model,
    systemPrompt: parent.systemPrompt,
    messages: [
      ...parent.messages.slice(0, parent.messages.length - inFlight),
      { role: 'user', content },
    ],
    tools: parent.tools,
    compaction: parent.compaction,
  }
  return createSnapshot(draft)
}
