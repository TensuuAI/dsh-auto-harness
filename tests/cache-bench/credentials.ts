/**
 * Decide whether a live provider credential is available.
 * Prints nothing. Callers must not log resolved secret values.
 */
import { Context } from '@deepseek-ai/cordis'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { LocalCredentialProvider } from '@deepseek-ai/dsh-credentials-local'

export const KEY_NAMES = ['DEEPSEEK_API_KEY', 'DEEPSEEK_API_TOKEN'] as const

export interface CredentialAvailability {
  readonly envConfigured: boolean
  readonly storeKeyConfigured: boolean
  readonly accountGrantConfigured: boolean
}

function envConfigured(name: string): boolean {
  const value = process.env[name]
  return value !== undefined && value.trim().length > 0
}

export async function readCredentialAvailability(dshHome: string): Promise<CredentialAvailability> {
  const ctx = new Context()
  try {
    await ctx.plugin(LocalCredentialProvider, { dshHome, watch: false })
    let storeKeyConfigured = false
    for (const name of KEY_NAMES) {
      const info = await ctx.credentials.describe(credentialRef(name))
      if (info.configured) storeKeyConfigured = true
    }
    const records = await ctx.credentials.listRecords()
    const accountGrantConfigured = records.some((record) => (
      record.kind === 'grant' && String(record.key).startsWith('deepseek-account-platform/')
    ))
    return {
      envConfigured: KEY_NAMES.some((name) => envConfigured(name)),
      storeKeyConfigured,
      accountGrantConfigured,
    }
  } finally {
    await ctx.fiber.dispose()
  }
}

export function credentialReady(availability: CredentialAvailability): boolean {
  return availability.envConfigured || availability.storeKeyConfigured || availability.accountGrantConfigured
}

/** Account sign-in is the route the Web profile saved. An API key uses the official route. */
export function providerFor(availability: CredentialAvailability): 'deepseek-account' | 'deepseek-official' {
  if (availability.accountGrantConfigured) return 'deepseek-account'
  return 'deepseek-official'
}
