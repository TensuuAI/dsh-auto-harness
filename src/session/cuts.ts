/** Where a probe fork cuts the parent log. */
export type ProbeCutKind = 'exact' | 'latest-started' | 'latest-completed' | 'automatic'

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
 * event once a turn has started. `automatic` includes the turn that just
 * finished: an open turn is cut at the last stored event, and a closed turn
 * uses `latest-completed`. `exact` is a caller-supplied checkpoint.
 */
export function resolveProbeCut(events: readonly ProbeCutEvent[], kind: ProbeCutKind, atSeq?: number): number {
  if (kind === 'automatic') return automaticProbeCut(events)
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

/**
 * Cut for an automatic check.
 * A turn that has started and not yet ended is included through the last stored
 * event, so the fork does not stop at the previous `turn/end`. A turn that has
 * already ended is included through the latest completed boundary, which stops
 * before the next turn starts.
 */
export function automaticProbeCut(events: readonly ProbeCutEvent[]): number {
  if (events.length === 0) throw new Error('probe cut requires a parent event')
  let lastStart = -1
  let lastEnd = -1
  for (const event of events) {
    if (event.type === 'turn/start' && event.seq > lastStart) lastStart = event.seq
    if (event.type === 'turn/end' && event.seq > lastEnd) lastEnd = event.seq
  }
  if (lastStart < 0) throw new Error('automatic probe cut requires a started turn')
  if (lastStart > lastEnd) {
    const last = events[events.length - 1]
    if (last === undefined) throw new Error('probe cut requires a parent event')
    return last.seq
  }
  return resolveProbeCut(events, 'latest-completed')
}
