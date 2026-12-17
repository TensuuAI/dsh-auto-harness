/** Loader plugin: one ordinary root agent on the local adapter route. */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type {} from '@deepseek-ai/dsh-agent'
import type { SessionId } from '@deepseek-ai/dsh-session'

export const name = 'harness-root-agent'
export const inject = ['agents', 'agentLoop']

export interface Config {
  provider: string
  model: string
  cwd?: string
}

export async function apply(ctx: Context, config: Config): Promise<void> {
  const sessionId = brandString<SessionId>(`harness-primary-${randomUUID()}`)
  const handle = await ctx.agents.create({
    sessionId,
    meta: config.cwd === undefined ? {} : { cwd: config.cwd },
    agentOptions: { provider: config.provider, model: config.model },
  })
  ctx.effect(() => () => handle.dispose(), 'harness-root-agent.handle')
}
