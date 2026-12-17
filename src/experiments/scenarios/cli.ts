/**
 * Writes the harness-local scenario JSONL. The npm script then runs analyze.
 * This file does not call a provider and does not read credentials.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runScenarioSuite } from './run.ts'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const OUTPUT = join(ROOT, 'tests/experiments/scenarios/last-run.jsonl')

async function main(): Promise<void> {
  const suite = await runScenarioSuite()
  mkdirSync(dirname(OUTPUT), { recursive: true })
  writeFileSync(OUTPUT, suite.jsonl)
  process.stderr.write(`scenarios ${String(suite.scenarioCount)} ${OUTPUT}\n`)
}

const entry = process.argv[1]
if (entry !== undefined && fileURLToPath(import.meta.url) === entry) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'scenario suite failed'
    process.stderr.write(`${message}\n`)
    process.exitCode = 1
  })
}
