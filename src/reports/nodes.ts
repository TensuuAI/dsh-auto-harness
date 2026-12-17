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
