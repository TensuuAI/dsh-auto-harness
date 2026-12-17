import { createHash } from 'node:crypto'
import type { InferenceSnapshot, SnapshotDraft, SnapshotMessage, SnapshotModel } from '../contracts/snapshot.ts'
import { assertSnapshotDraft, INFERENCE_SNAPSHOT_VERSION } from '../contracts/snapshot.ts'
import { canonicalJson } from './canonical.ts'
import type { JsonValue } from '../contracts/json.ts'

const PREFIX_MARK = 'dsh-auto-harness/prefix/v1'

function modelLines(model: SnapshotModel): string[] {
  return [
    model.provider,
    model.model,
    model.reasoningEffort ?? '',
    model.temperature === undefined ? '' : String(model.temperature),
    model.maxTokens === undefined ? '' : String(model.maxTokens),
    model.stop === undefined ? '' : model.stop.join('\u001f'),
  ]
}

function messageJson(message: SnapshotMessage): JsonValue {
  const value: { [key: string]: JsonValue } = {
    role: message.role,
    content: message.content,
  }
  if (message.name !== undefined) value['name'] = message.name
  if (message.toolCallId !== undefined) value['toolCallId'] = message.toolCallId
  if (message.toolCalls !== undefined) {
    value['toolCalls'] = message.toolCalls.map((call) => ({
      id: call.id,
      name: call.name,
      arguments: call.arguments,
    }))
  }
  return value
}

/** UTF-8 prefix material. `messageCount` keeps a leading message slice. */
export function canonicalPrefix(snapshot: SnapshotDraft, messageCount?: number): string {
  const count = messageCount ?? snapshot.messages.length
  if (!Number.isSafeInteger(count) || count < 0 || count > snapshot.messages.length) {
    throw new Error(`messageCount ${String(count)} is outside 0..${String(snapshot.messages.length)}`)
  }
  const tools: JsonValue = snapshot.tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }))
  const messages: JsonValue = snapshot.messages.slice(0, count).map(messageJson)
  return [
    PREFIX_MARK,
    ...modelLines(snapshot.model),
    snapshot.systemPrompt,
    canonicalJson(tools),
    canonicalJson(messages),
  ].join('\n')
}

export function hashPrefix(snapshot: SnapshotDraft, messageCount?: number): { prefixHash: string, prefixBytes: number } {
  const material = canonicalPrefix(snapshot, messageCount)
  const prefixBytes = Buffer.byteLength(material, 'utf8')
  const prefixHash = createHash('sha256').update(material, 'utf8').digest('hex')
  return { prefixHash, prefixBytes }
}

export function createSnapshot(draft: SnapshotDraft): InferenceSnapshot {
  assertSnapshotDraft(draft)
  const { prefixHash, prefixBytes } = hashPrefix(draft)
  const snapshot: InferenceSnapshot = {
    schemaVersion: INFERENCE_SNAPSHOT_VERSION,
    snapshotId: draft.snapshotId,
    capturedAt: draft.capturedAt,
    source: draft.source,
    sessionId: draft.sessionId,
    turn: draft.turn,
    step: draft.step,
    model: {
      provider: draft.model.provider,
      model: draft.model.model,
      ...draft.model.reasoningEffort === undefined ? {} : { reasoningEffort: draft.model.reasoningEffort },
      ...draft.model.temperature === undefined ? {} : { temperature: draft.model.temperature },
      ...draft.model.maxTokens === undefined ? {} : { maxTokens: draft.model.maxTokens },
      ...draft.model.stop === undefined ? {} : { stop: [...draft.model.stop] },
    },
    systemPrompt: draft.systemPrompt,
    messages: draft.messages.map((message) => ({
      role: message.role,
      content: message.content,
      ...message.name === undefined ? {} : { name: message.name },
      ...message.toolCallId === undefined ? {} : { toolCallId: message.toolCallId },
      ...message.toolCalls === undefined ? {} : {
        toolCalls: message.toolCalls.map((call) => ({
          id: call.id,
          name: call.name,
          arguments: call.arguments,
        })),
      },
    })),
    tools: draft.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    })),
    compaction: { ...draft.compaction },
    prefixHash,
    prefixBytes,
  }
  if (draft.parentSessionId !== undefined) snapshot.parentSessionId = draft.parentSessionId
  return snapshot
}
