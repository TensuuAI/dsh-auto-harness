import z from '@deepseek-ai/schemastery'
import { DEFAULT_CONTEXT_TOKEN_INTERVAL } from '../config.ts'
import { SURFACE_MODES } from './surface.ts'

/**
 * Live fields for the DSH settings page. Volatile fields update without
 * remounting the plugin. Ordinary test options are not part of this schema.
 */
export const Config = z.object({
  enabled: z.boolean().default(true).volatile(),
  mode: z.union(SURFACE_MODES).default('observe').volatile(),
  contextTokenInterval: z.number().step(1).min(1).default(DEFAULT_CONTEXT_TOKEN_INTERVAL).volatile(),
})
