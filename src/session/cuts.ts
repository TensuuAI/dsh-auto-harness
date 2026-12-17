/** Where a probe fork cuts the parent log. */
export type ProbeCutKind = 'exact' | 'latest-started' | 'latest-completed'

export interface ProbeCutEvent {
  type: string
  seq: number
  surfaceOp?: string
}

/**
 * Inclusive cut sequence.
 *
 * `latest-completed` matches session-controller `latestCompletedPrefixBoundary`:
 * the last `turn/end`, then any events after it until a `turn/start`, a user
 * message append, or `agent/inbox/spliced`. `latest-started` is the last stored
 * event once a turn has started. `exact` is a caller-supplied checkpoint.
 */
export function resolveProbeCut(events: readonly ProbeCutEvent[], kind: ProbeCutKind, atSeq?: number): number {
  if (kind === 'exact') {
    if (atSeq === undefined || !Number.isSafeInteger(atSeq) || atSeq < 0) {
      throw new Error('exact probe cut requires a checkpoint sequence')
    }
    return atSeq
  }
  if (events.length === 0) throw new Error('probe cut requires a parent event')
  if (kind === 'latest-started') {
    if (!events.some((event) => event.type === 'turn/start')) {
      throw new Error('latest-started probe cut requires a started turn')
    }
    const last = events[events.length - 1]
    if (last === undefined) throw new Error('probe cut requires a parent event')
    return last.seq
  }
  let boundary = -1
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type === 'turn/end') {
      boundary = event.seq
      break
    }
  }
  if (boundary < 0) throw new Error('latest-completed probe cut requires a completed turn')
  for (const event of events) {
    if (event.seq <= boundary) continue
    if (
      event.type === 'turn/start'
      || (event.type === 'user/message' && event.surfaceOp === 'append')
      || event.type === 'agent/inbox/spliced'
    ) break
    boundary = event.seq
  }
  return boundary
}
