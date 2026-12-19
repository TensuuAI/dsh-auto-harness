/** Default sizes: fixed token counts, then 80% of the active model's context limit. */
export const DEFAULT_TOKEN_NODES = '128K, 192K, 256K, 512K, 768K, 80%'

/** Used when the active model's context limit cannot be read. 80% of this is 800K. */
export const FALLBACK_CONTEXT_TOKENS = 1_000_000

const TOKEN_SCALE: Record<string, number> = { k: 1_000, m: 1_000_000 }

export interface ResolvedSizeNode {
  /** Stable label, such as `128K` or `80%`. Equal token counts keep the first label. */
  label: string
  tokens: number
}

/** Positive context limit, or 1,000,000 tokens when the model limit cannot be read. */
export function contextLimitTokens(contextWindow: number | undefined): number {
  if (typeof contextWindow === 'number' && Number.isInteger(contextWindow) && contextWindow > 0) return contextWindow
  return FALLBACK_CONTEXT_TOKENS
}

/**
 * Resolve the size box.
 * `128K` is 128,000 tokens and `1M` is 1,000,000. The letter case does not matter.
 * `80%` is that share of `contextWindow`, or of 1,000,000 when the limit cannot be read.
 * Entries that resolve to the same token count keep the first one.
 */
export function resolveSizeNodes(text: string, contextWindow: number | undefined): ResolvedSizeNode[] {
  const limit = contextLimitTokens(contextWindow)
  const nodes: ResolvedSizeNode[] = []
  const seen = new Set<number>()
  for (const part of text.split(/[,，\s]+/)) {
    const resolved = resolveSizePart(part, limit)
    if (resolved === undefined || seen.has(resolved.tokens)) continue
    seen.add(resolved.tokens)
    nodes.push(resolved)
  }
  nodes.sort((left, right) => left.tokens - right.tokens)
  return nodes
}

/** Pieces of the box that are not a fixed size or a percent. */
export function invalidSizeParts(text: string): string[] {
  const bad: string[] = []
  for (const part of text.split(/[,，\s]+/)) {
    const raw = part.trim()
    if (raw.length === 0) continue
    if (resolveSizePart(raw, FALLBACK_CONTEXT_TOKENS) === undefined) bad.push(raw)
  }
  return bad
}

/** Fixed sizes only, in token order. Percents use the 1,000,000-token fallback. */
export function parseTokenNodes(text: string): number[] {
  return resolveSizeNodes(text, undefined).map((node) => node.tokens)
}

/**
 * Largest configured size the prefix has reached and this session has not already reported.
 * A fired size also covers every smaller size. A duplicate token count is already one size.
 */
export function crossedSizeNode(
  prefixBytes: number,
  configured: string,
  contextWindow: number | undefined,
  fired: readonly string[],
): string | undefined {
  return evaluateNodes(prefixBytes / 4, configured, contextWindow, fired, 0).candidate
}

export function evaluateNodes(
  tokens: number,
  configured: string,
  contextWindow: number | undefined,
  fired: readonly string[],
  baseline: number,
) {
  const nodes = resolveSizeNodes(configured, contextWindow)
  let ceiling = baseline
  for (const node of nodes) {
    if (fired.includes(node.label) && node.tokens > ceiling) ceiling = node.tokens
  }
  const reached = nodes.filter(node => node.tokens <= tokens).at(-1)
  const candidate = reached && reached.tokens > ceiling ? reached.label : undefined
  const next = nodes.find(node => node.tokens > Math.max(tokens, ceiling))?.label ?? null
  const reason = reached === undefined ? 'below-threshold'
    : fired.includes(reached.label) ? 'already-fired'
    : reached.tokens <= baseline ? 'covered-by-compaction' : 'covered-by-higher-node'
  return { candidate, next, reason } as const
}

function resolveSizePart(part: string, limit: number): ResolvedSizeNode | undefined {
  const raw = part.trim()
  const percent = /^(\d+(?:\.\d+)?)%$/.exec(raw)
  if (percent !== null) {
    const value = Number(percent[1])
    if (!Number.isFinite(value) || value <= 0) return undefined
    const tokens = Math.floor(limit * value / 100)
    if (tokens <= 0) return undefined
    return { label: `${trimNumber(value)}%`, tokens }
  }
  const fixed = /^(\d+(?:\.\d+)?)([kKmM])?$/.exec(raw)
  if (fixed === null) return undefined
  const value = Number(fixed[1])
  if (!Number.isFinite(value) || value <= 0) return undefined
  const scale = fixed[2] === undefined ? 1 : TOKEN_SCALE[fixed[2].toLowerCase()] ?? 1
  const tokens = Math.round(value * scale)
  if (tokens <= 0) return undefined
  const label = fixed[2] === undefined ? trimNumber(value) : `${trimNumber(value)}${fixed[2].toUpperCase()}`
  return { label, tokens }
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value)
}
