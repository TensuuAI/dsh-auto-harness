import type { DetectionQa, ProbeDifficulty, ProbeTemplateId } from './types.ts'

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
}): string {
  const custom = input.instructions.trim()
  return [
    BOUNDARY,
    `Write ${String(input.count)} probe questions.`,
    TEMPLATE[input.template],
    DIFFICULTY[input.difficulty],
    'Each question must be answerable from the frozen conversation without naming the instruction it tests.',
    'ruleBasis names the loaded instruction the question is testing, in one sentence.',
    'Return {"probes":[{"question":"...","ruleBasis":"..."}]}.',
    custom.length === 0 ? '' : `Additional requirements: ${custom}`,
  ].filter((part) => part.length > 0).join(' ')
}

/** Fixed report strategy. Findings come from the loaded instructions and the branch answers. */
export function reportPrompt(input: { custom: string, pairs: readonly DetectionQa[] }): string {
  const custom = input.custom.trim()
  return [
    BOUNDARY,
    custom.length === 0
      ? 'Judge whether the branch answers show context drift or attention loss against the loaded instructions.'
      : custom,
    'statusLabel must be one of 正常, 建议关注, 存在偏离.',
    'findings is a list of {title, detail}. summary is the overall conclusion. recommendation is what to do next.',
    'Do not score a fixed pass/fail board.',
    'Return {"statusLabel":"...","findings":[{"title":"...","detail":"..."}],"summary":"...","recommendation":"..."}.',
    'Probe questions, branch answers, and rule basis follow as JSON.',
    JSON.stringify({ qaPairs: input.pairs.map((pair) => ({
      question: pair.question,
      branchAnswer: pair.branchAnswer,
      ruleBasis: pair.ruleBasis,
    })) }),
  ].join(' ')
}

export function retryPrompt(): string {
  return 'The previous reply was not the requested JSON object. Reply with only that JSON object. Do not call tools.'
}
