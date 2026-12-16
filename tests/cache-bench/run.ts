/**
 * Live prefix-cache entrypoint.
 * With no provider credential, stderr is only the missing variable names.
 * The DeepSeek boot stays behind that check so a missing key never reaches the network.
 */
import { homedir } from 'node:os'
import { credentialReady, KEY_NAMES, providerFor, readCredentialAvailability } from './credentials.ts'

function harnessHome(): string {
  const configured = process.env.DSH_HOME
  if (configured !== undefined && configured.trim().length > 0) return configured
  return `${homedir()}/.dsh`
}

const availability = await readCredentialAvailability(harnessHome())
if (!credentialReady(availability)) {
  process.stderr.write(`${KEY_NAMES.join('\n')}\n`)
  process.exit(1)
}

function redact(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/token=[^\s&]+/gi, 'token=[redacted]')
    .replace(/api[_-]?key["']?\s*[:=]\s*\S+/gi, 'api_key=[redacted]')
    .replace(/Rule \d+:[^\n]*/g, '[prompt]')
    .slice(0, 400)
}

try {
  const { runBench } = await import('./bench.ts')
  await runBench({
    provider: providerFor(availability),
    accountGrant: availability.accountGrantConfigured,
    storeKey: availability.storeKeyConfigured,
    envKey: availability.envConfigured,
  })
} catch (error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`${redact(message)}\n`)
  process.exit(1)
}
