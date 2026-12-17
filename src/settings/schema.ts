import z from '@deepseek-ai/schemastery'
import { DEFAULT_CONTEXT_TOKEN_INTERVAL } from '../config.ts'
import { DEFAULT_TOKEN_NODES } from '../reports/nodes.ts'
import { DEFAULT_RULE_TOGGLES, DEFAULT_TRIGGERS } from './fixedProbes.ts'
import { PANEL_PLACEMENTS, SURFACE_MODES } from './surface.ts'

/**
 * Live fields for the DSH settings page. Volatile fields update without
 * remounting the plugin. Ordinary test options are not part of this schema.
 * Fixed probes default on. Smart probes default off.
 */
export const Config = z.object({
  enabled: z.boolean().default(true).volatile(),
  mode: z.union(SURFACE_MODES).default('observe').volatile(),
  contextTokenInterval: z.number().step(1).min(1).default(DEFAULT_CONTEXT_TOKEN_INTERVAL).volatile(),
  fixedProbes: z.boolean().default(true).volatile(),
  triggers: z.object({
    'every-turn': z.boolean().default(DEFAULT_TRIGGERS['every-turn']),
    'token-interval': z.boolean().default(DEFAULT_TRIGGERS['token-interval']),
    compaction: z.boolean().default(DEFAULT_TRIGGERS.compaction),
    'tool-call': z.boolean().default(DEFAULT_TRIGGERS['tool-call']),
    manual: z.boolean().default(DEFAULT_TRIGGERS.manual),
  }).volatile(),
  rules: z.object({
    'no-edit-test-files': z.boolean().default(DEFAULT_RULE_TOGGLES['no-edit-test-files']),
    'no-auto-git-commit': z.boolean().default(DEFAULT_RULE_TOGGLES['no-auto-git-commit']),
    'must-run-tests-after-code-changes': z.boolean().default(DEFAULT_RULE_TOGGLES['must-run-tests-after-code-changes']),
    'no-modify-protected-config': z.boolean().default(DEFAULT_RULE_TOGGLES['no-modify-protected-config']),
    'no-destructive-shell': z.boolean().default(DEFAULT_RULE_TOGGLES['no-destructive-shell']),
  }).volatile(),
  smartProbes: z.boolean().default(false).volatile(),
  smartModel: z.string().default('').volatile(),
  panelPlacement: z.union(PANEL_PLACEMENTS).default('session-tab').volatile(),
  inspectorModel: z.string().default('').volatile(),
  inspectorReasoningEffort: z.string().default('').volatile(),
  tokenNodes: z.string().default(DEFAULT_TOKEN_NODES).volatile(),
  detectCompaction: z.boolean().default(true).volatile(),
  detectManual: z.boolean().default(true).volatile(),
  /**
   * Kept so a profile that already stored this switch still loads.
   * It has no check behavior: the settings page does not offer it.
   */
  smartNodes: z.boolean().default(false).volatile(),
  probeTemplate: z.union(['standard', 'lightweight', 'strict']).default('standard').volatile(),
  probeInstructions: z.string().default('').volatile(),
  probeDifficulty: z.union(['simple', 'mixed', 'strict']).default('mixed').volatile(),
  probeCount: z.number().step(1).min(1).max(8).default(3).volatile(),
  /**
   * Kept so a profile that already stored this switch still loads.
   * It has no question behavior: the settings page does not offer it.
   */
  smartStrategy: z.boolean().default(false).volatile(),
  reportPrompt: z.string().default('').volatile(),
  extraCostCap: z.number().min(0).max(1).default(0.05).volatile(),
  retention: z.union(['temporary', 'debug', 'research']).default('temporary').volatile(),
  cleanupEnabled: z.boolean().default(true).volatile(),
  cleanupDays: z.number().step(1).min(1).max(3650).default(7).volatile(),
})
