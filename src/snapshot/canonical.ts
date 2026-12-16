import { ContractError, isJsonValue, type JsonValue } from '../contracts/json.ts'

/** Canonical JSON: object keys sorted, array order preserved, no whitespace. */
export function canonicalJson(value: unknown): string {
  if (!isJsonValue(value)) throw new ContractError('canonical JSON rejects non-JSON values')
  return encode(value)
}

function encode(value: JsonValue): string {
  if (value === null) return 'null'
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return JSON.stringify(value)
    case 'number':
      if (!Number.isFinite(value)) throw new ContractError('canonical JSON rejects non-finite numbers')
      return JSON.stringify(value)
    case 'object':
      break
    default:
      throw new ContractError('canonical JSON rejects unsupported values')
  }
  if (Array.isArray(value)) return `[${value.map(encode).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${encode(value[key] as JsonValue)}`).join(',')}}`
}
