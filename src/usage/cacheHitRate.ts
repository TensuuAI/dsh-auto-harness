/**
 * Share of prompt tokens served from cache.
 * DSH records `input_tokens` and `cache_read_input_tokens` as separate
 * counters and sums them into `totalTokens`, so a hit rate divides the
 * cache read by that prompt total. A missing cache field stays null.
 */
export function cacheHitRate(
  inputTokens: number | null,
  cacheReadTokens: number | null,
  cacheWriteTokens: number | null,
): number | null {
  if (inputTokens === null || cacheReadTokens === null) return null
  const promptTokens = inputTokens + cacheReadTokens + (cacheWriteTokens ?? 0)
  if (promptTokens <= 0) return null
  return cacheReadTokens / promptTokens
}
