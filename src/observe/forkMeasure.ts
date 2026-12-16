import { ContractError } from '../contracts/json.ts'
import type { InferenceSnapshot } from '../contracts/snapshot.ts'
import { diffSnapshots, type FieldMismatch } from '../fidelity/diff.ts'
import { verifyPrefixFidelity, type PrefixFidelityReport } from '../fidelity/verify.ts'
import type { ObserveCapture } from './capture.ts'
import type { DisposableAgentFactory, SessionEventLike } from './types.ts'

export interface ForkSeed {
  seed: readonly SessionEventLike[]
  inheritedEventCount: number
  /** Seq of the last completed `turn/end`, inclusive. */
  forkAt: number
}

/** Same cut the DSH manager uses: the last `turn/end`, exclusive of the open turn. */
export function forkSeedCut(events: readonly SessionEventLike[]): ForkSeed {
  const ordered = [...events].sort((left, right) => left.seq - right.seq)
  let forkAt = -1
  let index = -1
  for (let cursor = 0; cursor < ordered.length; cursor += 1) {
    const event = ordered[cursor]
    if (event?.type === 'turn/end') {
      forkAt = event.seq
      index = cursor
    }
  }
  if (index < 0 || forkAt < 0) {
    throw new ContractError('fork measurement needs a completed turn/end; an empty seed is a fresh spawn')
  }
  return {
    seed: ordered.slice(0, index + 1),
    inheritedEventCount: forkAt + 1,
    forkAt,
  }
}

/**
 * Prefix-extension measurement for one disposable `agents.create` child.
 * `inputEqual` stays false: a fork is not the parent's effective input.
 */
export interface ForkPrefixMeasurement {
  label: 'prefix-extension'
  inputEqual: false
  childSessionId: string
  fidelity: PrefixFidelityReport
  drift: readonly FieldMismatch[]
}

export async function measureForkPrefix(input: {
  parent: InferenceSnapshot
  events: readonly SessionEventLike[]
  factory: DisposableAgentFactory
  inFlightMessageCount?: number
  capture?: ObserveCapture
  sessionId?: string
}): Promise<ForkPrefixMeasurement> {
  const cut = forkSeedCut(input.events)
  const sessionId = input.sessionId ?? `${input.parent.sessionId}:fork-probe`
  const created = await input.factory.create({
    sessionId,
    seed: cut.seed,
    inheritedEventCount: cut.inheritedEventCount,
    meta: { isSeeded: true },
    parentSource: { sessionId: input.parent.sessionId, endSeq: cut.inheritedEventCount },
  })
  const inFlight = input.inFlightMessageCount ?? 0
  const fidelity = verifyPrefixFidelity(input.parent, created.snapshot, {
    parentMessageCount: input.parent.messages.length - inFlight,
  })
  input.capture?.recordFidelity(fidelity)
  return {
    label: 'prefix-extension',
    inputEqual: false,
    childSessionId: created.sessionId,
    fidelity,
    drift: diffSnapshots(input.parent, created.snapshot),
  }
}
