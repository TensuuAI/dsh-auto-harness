import { RETENTION_MODES, type RetentionMode } from '../session/lifecycle.ts'

export const RETENTION_SETTING = RETENTION_MODES

export function retentionValue(value: unknown): RetentionMode {
  return value === 'debug' || value === 'research' ? value : 'temporary'
}
