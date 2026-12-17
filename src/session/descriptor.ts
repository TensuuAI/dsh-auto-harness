import { isHarnessSessionId } from './owned.ts'

/** Child-only identity DSH requires before a `subagent` session can be opened. */
export const HARNESS_SUBAGENT_PROVIDER = 'dsh-auto-harness'
export const HARNESS_DESCRIPTOR_VERSION = 3

export type HarnessDescriptorRole = 'check' | 'answer'

export interface HarnessDescriptor {
  version: typeof HARNESS_DESCRIPTOR_VERSION
  mode: 'one-shot'
  provider: typeof HARNESS_SUBAGENT_PROVIDER
  label: string
}

export interface DescriptorEvent {
  type: string
  seq: number
  time?: number
  data?: unknown
}

export interface DescriptorTarget {
  sessionId: string
  role: HarnessDescriptorRole
  index: number
}

export interface LiveDescriptorSession {
  inheritedEventCount?: number
  snapshotEvents?: () => readonly DescriptorEvent[]
  append?: (type: 'subagent/descriptor', data: HarnessDescriptor) => { seq?: number }
}

export interface DescriptorWriteHandle {
  inheritedEventCount: number
  read(): Promise<{ events: readonly DescriptorEvent[] }>
  append(events: readonly DescriptorEvent[]): Promise<void>
  flush(): Promise<void>
  close(): Promise<void>
}

export interface DescriptorStore {
  open(id: string, access: 'write'): Promise<DescriptorWriteHandle>
}

export interface DescriptorRepairHost {
  live?: (sessionId: string) => LiveDescriptorSession | undefined
  store?: DescriptorStore
}

export type DescriptorRepairStatus = 'appended' | 'present' | 'skipped' | 'busy'

const inflight = new Map<string, Promise<DescriptorRepairStatus>>()

/** One-shot identity. A probe after the first keeps its index in the label. */
export function harnessDescriptor(role: HarnessDescriptorRole, index = 1): HarnessDescriptor {
  return {
    version: HARNESS_DESCRIPTOR_VERSION,
    mode: 'one-shot',
    provider: HARNESS_SUBAGENT_PROVIDER,
    label: role === 'check' ? 'check' : index > 1 ? `answer ${index}` : 'answer',
  }
}

/** A descriptor inside the forked prefix does not make this child openable. */
export function suffixHasDescriptor(events: readonly DescriptorEvent[], inheritedEventCount: number): boolean {
  return events.some((event) => event.type === 'subagent/descriptor' && event.seq >= inheritedEventCount)
}

/**
 * The next child-owned descriptor, or undefined when the suffix already has one.
 * The sequence continues the log, and it is never placed inside the forked prefix.
 */
export function descriptorEventFor(
  events: readonly DescriptorEvent[],
  inheritedEventCount: number,
  descriptor: HarnessDescriptor,
  now: number,
): DescriptorEvent | undefined {
  if (suffixHasDescriptor(events, inheritedEventCount)) return undefined
  const next = events.reduce((max, event) => Math.max(max, event.seq), -1) + 1
  if (next < inheritedEventCount) throw new Error('harness descriptor cannot continue the child log')
  return { type: 'subagent/descriptor', seq: next, time: now, data: descriptor }
}

export function descriptorTargets(reports: readonly {
  inspectorSessionId?: string
  probeSessionIds?: readonly string[]
}[]): DescriptorTarget[] {
  const seen = new Set<string>()
  const targets: DescriptorTarget[] = []
  for (const report of reports) {
    const inspector = report.inspectorSessionId
    if (typeof inspector === 'string' && isHarnessSessionId(inspector) && !seen.has(inspector)) {
      seen.add(inspector)
      targets.push({ sessionId: inspector, role: 'check', index: 1 })
    }
    const probes = report.probeSessionIds ?? []
    probes.forEach((id, offset) => {
      if (!isHarnessSessionId(id) || seen.has(id)) return
      seen.add(id)
      targets.push({ sessionId: id, role: 'answer', index: offset + 1 })
    })
  }
  return targets
}

/** Append on a live child. Skips when the session cannot accept the event. */
export function appendLiveDescriptor(
  session: LiveDescriptorSession | undefined,
  role: HarnessDescriptorRole,
  index = 1,
): 'appended' | 'present' | 'skipped' {
  if (session === undefined || typeof session.append !== 'function') return 'skipped'
  const inherited = session.inheritedEventCount ?? 0
  const events = readLiveEvents(session)
  if (events !== undefined && suffixHasDescriptor(events, inherited)) return 'present'
  const written = session.append('subagent/descriptor', harnessDescriptor(role, index))
  if (typeof written?.seq === 'number' && written.seq < inherited) {
    throw new Error('harness descriptor landed in the forked prefix')
  }
  return 'appended'
}

/** Append one descriptor to a cold log and flush it. A second call leaves the log unchanged. */
export async function ensureStoredDescriptor(
  store: DescriptorStore,
  sessionId: string,
  role: HarnessDescriptorRole,
  index = 1,
  now = Date.now(),
): Promise<'appended' | 'present'> {
  const handle = await store.open(sessionId, 'write')
  try {
    const events = (await handle.read()).events
    const pending = descriptorEventFor(events, handle.inheritedEventCount, harnessDescriptor(role, index), now)
    if (pending === undefined) return 'present'
    await handle.append([pending])
    await handle.flush()
    return 'appended'
  } finally {
    await handle.close()
  }
}

/**
 * Give one harness child the descriptor it needs to open.
 * A live session is written in place. A cold log is opened, appended, and flushed.
 * Calls for the same id share one write, so startup and a click do not fight over the lock.
 */
export function repairHarnessDescriptor(
  host: DescriptorRepairHost,
  target: DescriptorTarget,
): Promise<DescriptorRepairStatus> {
  const current = inflight.get(target.sessionId)
  if (current !== undefined) return current
  const task = repairOnce(host, target).finally(() => {
    if (inflight.get(target.sessionId) === task) inflight.delete(target.sessionId)
  })
  inflight.set(target.sessionId, task)
  return task
}

/** Repair every harness child named by a stored report. One failure leaves the others to proceed. */
export async function repairHarnessDescriptors(
  host: DescriptorRepairHost,
  reports: readonly { inspectorSessionId?: string, probeSessionIds?: readonly string[] }[],
): Promise<void> {
  for (const target of descriptorTargets(reports)) {
    try {
      await repairHarnessDescriptor(host, target)
    } catch {
      // The click retries this child. The next report still gets its descriptor.
    }
  }
}

async function repairOnce(host: DescriptorRepairHost, target: DescriptorTarget): Promise<DescriptorRepairStatus> {
  const live = host.live?.(target.sessionId)
  if (live !== undefined && typeof live.append === 'function') {
    return appendLiveDescriptor(live, target.role, target.index)
  }
  if (host.store === undefined) return 'skipped'
  try {
    return await ensureStoredDescriptor(host.store, target.sessionId, target.role, target.index)
  } catch (error) {
    if (!isWriteOwned(error)) {
      if (isMissingSession(error)) throw new Error('session')
      throw error
    }
    const again = host.live?.(target.sessionId)
    if (again !== undefined && typeof again.append === 'function') {
      return appendLiveDescriptor(again, target.role, target.index)
    }
    return 'busy'
  }
}

function readLiveEvents(session: LiveDescriptorSession): readonly DescriptorEvent[] | undefined {
  if (typeof session.snapshotEvents !== 'function') return undefined
  try {
    return session.snapshotEvents()
  } catch {
    return undefined
  }
}

function isWriteOwned(error: unknown): boolean {
  return error instanceof Error && error.name === 'SessionAlreadyOwnedError'
}

function isMissingSession(error: unknown): boolean {
  return error instanceof Error && error.name === 'SessionPersistenceNotFoundError'
}
