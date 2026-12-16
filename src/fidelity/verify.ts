import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import { canonicalJson } from '../snapshot/canonical.ts'
import { hashPrefix } from '../snapshot/prefixHash.ts'
import { diffSnapshots, type FieldMismatch } from './diff.ts'

export interface PrefixFidelityReport {
  /** Stored hashes recompute, and the child keeps the selected parent prefix. */
  ok: boolean
  /** Full effective inputs hash equal, including messages appended after the cut. */
  prefixHashEqual: boolean
  extendsPrefix: boolean
  storedHashesMatch: boolean
  modelMatch: boolean
  systemPromptMatch: boolean
  toolsMatch: boolean
  compactionMatch: boolean
  parentPrefixHash: string
  childPrefixHash: string
  sharedPrefixHash: string
  sharedMessageCount: number
  appendedMessageCount: number
  /** Differences inside the compared prefix. Appended messages are omitted. */
  mismatches: readonly FieldMismatch[]
}

export interface PrefixFidelityOptions {
  /**
   * Leading parent messages that form the expected shared prefix.
   * Fork checks pass the completed-turn cut. The default is the full parent transcript.
   */
  parentMessageCount?: number
}

function sameModel(left: InferenceSnapshot, right: InferenceSnapshot): boolean {
  return canonicalJson({ ...left.model }) === canonicalJson({ ...right.model })
}

export function verifyPrefixFidelity(
  parent: InferenceSnapshot,
  child: InferenceSnapshot,
  options: PrefixFidelityOptions = {},
): PrefixFidelityReport {
  const parentMessageCount = options.parentMessageCount ?? parent.messages.length
  if (!Number.isSafeInteger(parentMessageCount) || parentMessageCount < 0 || parentMessageCount > parent.messages.length) {
    throw new Error(`parentMessageCount ${String(parentMessageCount)} is outside the parent transcript`)
  }
  const parentHash = hashPrefix(parent)
  const childHash = hashPrefix(child)
  const comparable = Math.min(parentMessageCount, child.messages.length)
  const shared = hashPrefix(child, comparable)
  const parentCut = hashPrefix(parent, parentMessageCount)
  const storedHashesMatch = parent.prefixHash === parentHash.prefixHash
    && child.prefixHash === childHash.prefixHash
    && parent.prefixBytes === parentHash.prefixBytes
    && child.prefixBytes === childHash.prefixBytes
  const modelMatch = sameModel(parent, child)
  const systemPromptMatch = parent.systemPrompt === child.systemPrompt
  const toolsMatch = canonicalJson(parent.tools.map((tool) => ({ ...tool })))
    === canonicalJson(child.tools.map((tool) => ({ ...tool })))
  const compactionMatch = canonicalJson({ ...parent.compaction }) === canonicalJson({ ...child.compaction })
  const parentSlice = parent.messages.slice(0, parentMessageCount)
  const childSlice = child.messages.slice(0, parentMessageCount)
  const messagePrefix = child.messages.length >= parentMessageCount
    && canonicalJson(parentSlice.map((message) => ({ ...message })))
      === canonicalJson(childSlice.map((message) => ({ ...message })))
  const extendsPrefix = modelMatch
    && systemPromptMatch
    && toolsMatch
    && compactionMatch
    && messagePrefix
    && shared.prefixHash === parentCut.prefixHash
  const mismatches = diffSnapshots(parent, child).filter((mismatch) => {
    if (mismatch.path === 'source' || mismatch.path === 'sessionId' || mismatch.path === 'parentSessionId') return false
    if (mismatch.path === 'turn' || mismatch.path === 'step' || mismatch.path === 'prefixHash') return false
    if (mismatch.path === 'messages.length') return parentMessageCount === parent.messages.length && child.messages.length < parent.messages.length
    const indexed = /^messages\[(\d+)\]$/.exec(mismatch.path)
    if (indexed?.[1] !== undefined && Number(indexed[1]) >= parentMessageCount) return false
    return true
  })
  return {
    ok: storedHashesMatch && extendsPrefix && mismatches.length === 0,
    prefixHashEqual: parentHash.prefixHash === childHash.prefixHash,
    extendsPrefix,
    storedHashesMatch,
    modelMatch,
    systemPromptMatch,
    toolsMatch,
    compactionMatch,
    parentPrefixHash: parentHash.prefixHash,
    childPrefixHash: childHash.prefixHash,
    sharedPrefixHash: shared.prefixHash,
    sharedMessageCount: parentMessageCount,
    appendedMessageCount: Math.max(0, child.messages.length - parentMessageCount),
    mismatches,
  }
}
