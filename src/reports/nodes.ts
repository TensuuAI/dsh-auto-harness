/** Parse `32K, 64K, 128K` into token counts. A trailing K means 1024. */
export function parseTokenNodes(text: string): number[] {
  const nodes: number[] = []
  for (const part of text.split(/[,，\s]+/)) {
    const match = /^(\d+(?:\.\d+)?)([kK])?$/.exec(part.trim())
    if (match === null) continue
    const value = Number(match[1])
    if (!Number.isFinite(value) || value <= 0) continue
    const tokens = match[2] === undefined ? Math.round(value) : Math.round(value * 1024)
    if (tokens > 0 && !nodes.includes(tokens)) nodes.push(tokens)
  }
  nodes.sort((left, right) => left - right)
  return nodes
}

export function nodeLabel(tokens: number): string {
  if (tokens % 1024 === 0) return `${String(tokens / 1024)}K`
  return String(tokens)
}

/** One size check per session, at 80% of the active model's context limit. */
export const CONTEXT_SIZE_NODE = 'context-80'

/** Used only when the active model's context limit cannot be read. 80% of this is 800K. */
export const FALLBACK_CONTEXT_TOKENS = 1_000_000

/** Token line for one size check. An unreadable limit uses 80% of 1M. */
export function contextSizeTokens(contextWindow: number | undefined): number {
  const limit = typeof contextWindow === 'number' && Number.isInteger(contextWindow) && contextWindow > 0
    ? contextWindow
    : FALLBACK_CONTEXT_TOKENS
  return Math.floor(limit * 0.8)
}

/**
 * The size check fires once, when the prefix reaches 80% of the context limit.
 * `contextWindow` comes from the active model's resolved context. An unreadable limit uses 1M.
 */
export function crossedContextSize(
  prefixBytes: number,
  contextWindow: number | undefined,
  fired: readonly string[],
): string | undefined {
  if (fired.includes(CONTEXT_SIZE_NODE)) return undefined
  if (prefixBytes / 4 < contextSizeTokens(contextWindow)) return undefined
  return CONTEXT_SIZE_NODE
}

/**
 * Highest configured node the prefix has reached and this session has not already reported.
 * A fired node also covers every smaller node, so a later turn does not walk back down the list.
 */
export function crossedTokenNode(prefixBytes: number, configured: string, fired: readonly string[]): string | undefined {
  const tokens = prefixBytes / 4
  const nodes = parseTokenNodes(configured)
  let ceiling = -1
  for (const node of nodes) {
    if (fired.includes(nodeLabel(node)) && node > ceiling) ceiling = node
  }
  let chosen: { tokens: number, label: string } | undefined
  for (const node of nodes) {
    const label = nodeLabel(node)
    if (node <= ceiling || tokens < node || fired.includes(label)) continue
    if (chosen === undefined || node > chosen.tokens) chosen = { tokens: node, label }
  }
  return chosen?.label
}
