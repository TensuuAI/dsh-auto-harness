import { ContractError } from '../contracts/json.ts'
import { PRESET_TEMPLATES } from './presets.ts'
import {
  TEMPLATE_IDS,
  TEMPLATE_STAGES,
  type CustomTemplateText,
  type PresetTemplateId,
  type PromptTemplate,
  type TemplateId,
  type TemplateStage,
} from './types.ts'

export {
  TEMPLATE_IDS,
  TEMPLATE_STAGES,
  type CustomTemplateText,
  type PresetTemplateId,
  type PromptTemplate,
  type TemplateId,
  type TemplateStage,
  type TemplateStages,
} from './types.ts'

export function isTemplateId(value: string): value is TemplateId {
  return (TEMPLATE_IDS as readonly string[]).includes(value)
}

export function isTemplateStage(value: string): value is TemplateStage {
  return (TEMPLATE_STAGES as readonly string[]).includes(value)
}

export function listPresetTemplates(): readonly PromptTemplate[] {
  return [
    PRESET_TEMPLATES.standard,
    PRESET_TEMPLATES.lightweight,
    PRESET_TEMPLATES.strict,
    PRESET_TEMPLATES.workflow,
    PRESET_TEMPLATES.research,
  ]
}

function requireStageText(value: string, label: string): string {
  if (value.trim().length === 0) throw new ContractError(`${label} must be non-empty`)
  return value
}

export function assertCustomTemplate(text: CustomTemplateText): CustomTemplateText {
  return {
    probeGeneration: requireStageText(text.probeGeneration, 'custom.probeGeneration'),
    evaluation: requireStageText(text.evaluation, 'custom.evaluation'),
    policyLearning: requireStageText(text.policyLearning, 'custom.policyLearning'),
    interventionAdvice: requireStageText(text.interventionAdvice, 'custom.interventionAdvice'),
  }
}

export function resolveTemplate(id: TemplateId, custom?: CustomTemplateText): PromptTemplate {
  if (id === 'custom') {
    if (custom === undefined) throw new ContractError('custom template requires stage text')
    const stages = assertCustomTemplate(custom)
    return {
      id: 'custom',
      title: 'Custom',
      purpose: 'Caller-supplied detection instructions for the four inspector stages.',
      stages,
    }
  }
  return PRESET_TEMPLATES[id]
}
