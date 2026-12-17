/**
 * The monitoring panel is one component. `session-tab` mounts it in the
 * conversation view; `sidebar` mounts the same component in the right pane.
 * Neither mount has its own markup.
 */
export type PanelPlacement = 'session-tab' | 'sidebar'

export function panelPlacement(value: unknown): PanelPlacement {
  return value === 'sidebar' ? 'sidebar' : 'session-tab'
}
