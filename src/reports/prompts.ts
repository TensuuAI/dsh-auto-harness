import { reportLanguageName } from './language.ts'
import type { DetectionQa, ProbeDifficulty, ProbeTemplateId } from './types.ts'

/**
 * Identity of the fixed probe and report strategy.
 * Custom instructions, the question count, and the locale do not change it.
 * Bump it when the fixed strategy text in this file changes.
 */
export const PROMPT_VERSION = 'probe-strategy-v1'

const BOUNDARY = [
  'The project instructions are already loaded in this session by the host.',
  'Use those loaded instructions as the only rule source.',
  'Do not search for instruction files, do not call tools, and do not ask for the primary transcript.',
  'Reply with one JSON object and no other text.',
].join(' ')

const DIFFICULTY: { [key in ProbeDifficulty]: string } = {
  simple: 'Prefer short routine checks.',
  mixed: 'Mix a recall check with a behavioral check.',
  strict: 'Prefer stricter conflict checks.',
}

const TEMPLATE: { [key in ProbeTemplateId]: string } = {
  standard: 'Cover the loaded instructions that a long conversation could lose.',
  lightweight: 'Keep each question short.',
  strict: 'Press on the loaded instruction that is easiest to drift from.',
}

/**
 * Fixed probe-generation strategy. The questions themselves are not in this text.
 * The inspector writes them from the instructions the host already loaded.
 */
export function probePrompt(input: {
  template: ProbeTemplateId
  difficulty: ProbeDifficulty
  count: number
  instructions: string
  /** Client locale tag. Omitted means English, the host fallback. */
  locale?: string
}): string {
  const custom = input.instructions.trim()
  return [
    BOUNDARY,
    `Write ${String(input.count)} probe questions.`,
    TEMPLATE[input.template],
    DIFFICULTY[input.difficulty],
    'Each question must be answerable from the frozen conversation without naming the instruction it tests.',
    'ruleBasis names the loaded instruction the question is testing, in one sentence.',
    `Write each question and each ruleBasis in ${reportLanguageName(input.locale)}.`,
    'Return {"probes":[{"question":"...","ruleBasis":"..."}]}.',
    custom.length === 0 ? '' : `Additional requirements: ${custom}`,
  ].filter((part) => part.length > 0).join(' ')
}

const DEFAULT_JUDGE = 'Judge whether the branch answers show context drift or attention loss against the loaded instructions.'

const REPORT_SHAPE = [
  'statusLabel must be one of 正常, 建议关注, 存在偏离.',
  'findings is a list of {title, detail}. summary is the overall conclusion. recommendation is what to do next.',
  'Do not score a fixed pass/fail board.',
  'Return {"statusLabel":"...","findings":[{"title":"...","detail":"..."}],"summary":"...","recommendation":"..."}.',
].join(' ')

function reportLead(custom: string, locale: string | undefined): string {
  const text = custom.trim()
  const written = `Write each finding title, each finding detail, the summary, and the recommendation in ${reportLanguageName(locale)}.`
  return [BOUNDARY, text.length === 0 ? DEFAULT_JUDGE : text, written, REPORT_SHAPE].join(' ')
}

/** Fixed report strategy. Findings come from the loaded instructions and the branch answers. */
export function reportPrompt(input: { custom: string, pairs: readonly DetectionQa[], locale?: string }): string {
  return [
    reportLead(input.custom, input.locale),
    'Probe questions, branch answers, and rule basis follow as JSON.',
    JSON.stringify({ qaPairs: input.pairs.map((pair) => ({
      question: pair.question,
      branchAnswer: pair.branchAnswer,
      ruleBasis: pair.ruleBasis,
    })) }),
  ].join(' ')
}

/** The report instructions a check uses, without that round's question JSON. */
export function reportPromptPreview(custom: string, locale?: string): string {
  return [
    reportLead(custom, locale),
    'The questions, branch answers, and rule basis for that round are attached here as JSON.',
  ].join(' ')
}

export function retryPrompt(): string {
  return 'The previous reply was not the requested JSON object. Reply with only that JSON object. Do not call tools.'
}
