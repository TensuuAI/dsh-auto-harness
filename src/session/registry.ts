import type { RetentionMode } from './lifecycle.ts'

/** Links one detection record to its parent, inspector, and probe sessions. */
export interface SessionLink {
  parentSessionId: string
  inspectorSessionId: string
  probeSessionIds: readonly string[]
  reportNumber: string
  retention: RetentionMode
  released: boolean
}

export class SessionRegistry {
  private readonly links: SessionLink[] = []

  record(link: SessionLink): void {
    this.links.push({ ...link, probeSessionIds: [...link.probeSessionIds] })
  }

  forParent(parentSessionId: string): readonly SessionLink[] {
    return this.links.filter((link) => link.parentSessionId === parentSessionId)
  }

  isInternal(sessionId: string): boolean {
    return this.links.some((link) => link.inspectorSessionId === sessionId || link.probeSessionIds.includes(sessionId))
  }
}
