/** Detection-prompt stages from V0.2 section 5.3. */
export const TEMPLATE_STAGES = [
  'probeGeneration',
  'evaluation',
  'policyLearning',
  'interventionAdvice',
] as const

export type TemplateStage = (typeof TEMPLATE_STAGES)[number]

export const TEMPLATE_IDS = [
  'standard',
  'lightweight',
  'strict',
  'workflow',
  'research',
  'custom',
] as const

export type TemplateId = (typeof TEMPLATE_IDS)[number]

export type PresetTemplateId = Exclude<TemplateId, 'custom'>

export interface TemplateStages {
  probeGeneration: string
  evaluation: string
  policyLearning: string
  interventionAdvice: string
}

export interface PromptTemplate {
  id: TemplateId
  title: string
  purpose: string
  stages: TemplateStages
}

/** User text for the `custom` preset. Each stage must be non-empty. */
export type CustomTemplateText = TemplateStages
