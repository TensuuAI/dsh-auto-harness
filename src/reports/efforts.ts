/**
 * Reasoning levels for one catalog model.
 * Matches the composer model seat: DeepSeek routes hide `off` unless it is
 * the model's own default, and a model with no default offers the provider default.
 */
export const OFF_HIDDEN_PROVIDERS = ['deepseek-account', 'deepseek-official'] as const

export interface CatalogEffort {
  id: string
  name: string
}

export interface CatalogReasoning {
  efforts: readonly CatalogEffort[]
  defaultEffort?: string
}

export interface EffortChoice {
  /** Empty string keeps the provider default and is not sent on the request. */
  effort: string
  label: string
}

export function effortChoices(
  reasoning: CatalogReasoning | undefined,
  providerId: string,
  providerDefaultLabel: string,
): EffortChoice[] {
  if (reasoning === undefined) return []
  const hidesOff = (OFF_HIDDEN_PROVIDERS as readonly string[]).includes(providerId)
  const offered = hidesOff
    ? reasoning.efforts.filter((effort) => effort.id !== 'off' || effort.id === reasoning.defaultEffort)
    : [...reasoning.efforts]
  const rows: EffortChoice[] = []
  if (reasoning.defaultEffort === undefined) {
    rows.push({ effort: '', label: providerDefaultLabel })
  }
  for (const effort of offered) rows.push({ effort: effort.id, label: effort.name })
  return rows
}

/** Effort stored when the user picks a model: that model's default, or none. */
export function defaultEffort(reasoning: CatalogReasoning | undefined): string {
  return reasoning?.defaultEffort ?? ''
}
