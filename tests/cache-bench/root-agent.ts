/** One ordinary root agent on the provider route selected for the cache bench. */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type {} from '@deepseek-ai/dsh-agent'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'

export const name = 'harness-cache-root-agent'
export const inject = ['agents', 'agentLoop']

export interface Config {
  provider: string
  model: string
  reasoningEffort?: string
  maxTokens?: number
}

export async function apply(ctx: Context, config: Config): Promise<void> {
  const sessionId = brandString<SessionId>(`harness-cache-${randomUUID()}`)
  const handle = await ctx.agents.create({
    sessionId,
    meta: { cwd: process.cwd() },
    agentOptions: {
      provider: config.provider,
      model: config.model,
      ...config.reasoningEffort === undefined
        ? {}
        : { reasoningEffort: brandString<ReasoningEffortId>(config.reasoningEffort) },
      ...config.maxTokens === undefined ? {} : { maxTokens: config.maxTokens },
    },
  })
  ctx.effect(() => () => handle.dispose(), 'harness-cache-root-agent.handle')
}
