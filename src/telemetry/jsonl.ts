import { ContractError } from '../contracts/json.ts'
import { TELEMETRY_VERSION, type TelemetryRecord } from '../contracts/telemetry.ts'

export { TELEMETRY_VERSION } from '../contracts/telemetry.ts'

function assertRecord(value: unknown): TelemetryRecord {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ContractError('telemetry row must be a JSON object')
  }
  const record = value as { v?: unknown, type?: unknown, seq?: unknown, runId?: unknown, ts?: unknown }
  if (record.v !== TELEMETRY_VERSION) {
    throw new ContractError(`telemetry v must be ${String(TELEMETRY_VERSION)}`)
  }
  if (typeof record.type !== 'string' || record.type.length === 0) {
    throw new ContractError('telemetry type must be a non-empty string')
  }
  if (typeof record.runId !== 'string' || record.runId.length === 0) {
    throw new ContractError('telemetry runId must be a non-empty string')
  }
  if (typeof record.ts !== 'string' || record.ts.length === 0) {
    throw new ContractError('telemetry ts must be a non-empty string')
  }
  if (typeof record.seq !== 'number' || !Number.isSafeInteger(record.seq) || record.seq < 0) {
    throw new ContractError('telemetry seq must be a non-negative integer')
  }
  return value as TelemetryRecord
}

/** One compact JSON object per line, with a trailing newline. */
export function serializeTelemetry(records: readonly TelemetryRecord[]): string {
  return records.map((record) => {
    assertRecord(record)
    return JSON.stringify(record)
  }).join('\n') + (records.length > 0 ? '\n' : '')
}

export function parseTelemetry(text: string): TelemetryRecord[] {
  if (text.length === 0) return []
  if (!text.endsWith('\n')) throw new ContractError('telemetry JSONL must end with a newline')
  const lines = text.slice(0, -1).split('\n')
  return lines.map((line, index) => {
    if (line.length === 0) throw new ContractError(`telemetry line ${String(index + 1)} is empty`)
    let parsed: unknown
    try {
      parsed = JSON.parse(line) as unknown
    } catch {
      throw new ContractError(`telemetry line ${String(index + 1)} is not JSON`)
    }
    return assertRecord(parsed)
  })
}
