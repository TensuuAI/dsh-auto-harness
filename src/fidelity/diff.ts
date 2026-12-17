import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import type { JsonValue } from '../contracts/json.ts'
import { canonicalJson } from '../snapshot/canonical.ts'

export interface FieldMismatch {
  path: string
  detail: string
}

function textOf(value: unknown): string {
  const json = JSON.parse(JSON.stringify(value ?? null)) as JsonValue
  return canonicalJson(json)
}

function differ(path: string, left: unknown, right: unknown, out: FieldMismatch[]): void {
  const leftText = textOf(left)
  const rightText = textOf(right)
  if (leftText !== rightText) out.push({ path, detail: `left ${leftText} vs right ${rightText}` })
}

/** Structural diff of two snapshots. Message and tool order is significant. */
export function diffSnapshots(left: InferenceSnapshot, right: InferenceSnapshot): FieldMismatch[] {
  const mismatches: FieldMismatch[] = []
  differ('schemaVersion', left.schemaVersion, right.schemaVersion, mismatches)
  differ('source', left.source, right.source, mismatches)
  differ('sessionId', left.sessionId, right.sessionId, mismatches)
  differ('parentSessionId', left.parentSessionId ?? null, right.parentSessionId ?? null, mismatches)
  differ('turn', left.turn, right.turn, mismatches)
  differ('step', left.step, right.step, mismatches)
  differ('systemPrompt', left.systemPrompt, right.systemPrompt, mismatches)
  differ('model', left.model, right.model, mismatches)
  differ('tools', left.tools, right.tools, mismatches)
  differ('compaction', left.compaction, right.compaction, mismatches)
  const shared = Math.min(left.messages.length, right.messages.length)
  for (let index = 0; index < shared; index += 1) {
    differ(`messages[${String(index)}]`, left.messages[index] ?? null, right.messages[index] ?? null, mismatches)
  }
  if (left.messages.length !== right.messages.length) {
    mismatches.push({
      path: 'messages.length',
      detail: `${String(left.messages.length)} vs ${String(right.messages.length)}`,
    })
  }
  differ('prefixHash', left.prefixHash, right.prefixHash, mismatches)
  return mismatches
}
