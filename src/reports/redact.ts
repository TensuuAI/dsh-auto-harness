/** Strip credential-shaped text. The report keeps the probe Q&A the user asked to store. */
export function redactText(value: string, limit = 4_000): string {
  const cleaned = value
    .replace(/(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{6,}/g, '$1[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/token=[^\s&]+/gi, 'token=[redacted]')
  return cleaned.length > limit ? cleaned.slice(0, limit) : cleaned
}
