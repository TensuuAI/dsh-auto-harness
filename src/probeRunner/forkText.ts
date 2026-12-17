/**
 * Model-visible text copied from DSH `withResultDeliveryGuidance`.
 * Parent-delivered fork children append this to the initial task.
 * Source: packages/subagent/subagent/src/continuation-messages.ts
 * at deepseek-harness 5cbf6b8d614020bb10f4c1343b0f26c61a40767f.
 */
export const FORK_RESULT_DELIVERY_GUIDANCE
  = 'Your final answer is delivered automatically if your '
    + 'parent is still online. Include the result and relevant evidence in that answer; the parent does not '
    + 'receive your full transcript, tool output, or reasoning. If your last action is a message to your '
    + 'parent, the completion notice omits your final answer; include the result and relevant evidence in that message.'

/** Model-visible relay prefix. The sender name is the parent's name in the subagent tree. */
export function forkRelayPrefix(parentName: string): string {
  return `Agent ${parentName} sent a message: `
}

export interface ForkProjectionOptions {
  task: string
  parentName?: string
  /** Tail messages belonging to the parent's open turn. They are not seeded. */
  inFlightMessageCount?: number
  /** Shipped `dsh-tool-subagent` uses parent delivery and appends the guidance. */
  delivery?: 'parent' | 'caller'
  snapshotId: string
  sessionId: string
  capturedAt: string
  turn?: number
  step?: number
}
