/**
 * `npm run test:cache-bench` entry. Node 24 boots DSH; this file stays on the harness typecheck.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'

function node24(): string {
  const fromEnv = process.env.DSH_NODE
  if (fromEnv !== undefined && existsSync(fromEnv)) return fromEnv
  const fallback = join(homedir(), 'node24', 'bin', 'node')
  if (existsSync(fallback)) return fallback
  throw new Error('Node 24 is required to boot DSH. Set DSH_NODE or install it at ~/node24.')
}

const node = node24()
const tsx = '/agent/dsh/node_modules/tsx/dist/esm/index.mjs'
const script = fileURLToPath(new URL('./cache-bench/run.ts', import.meta.url))
const dshHome = process.env.DSH_HOME !== undefined && process.env.DSH_HOME.trim().length > 0
  ? process.env.DSH_HOME
  : join(homedir(), '.dsh')
const child = spawn(node, ['--import', tsx, script], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PATH: `${join(homedir(), 'node24', 'bin')}${delimiter}${process.env.PATH ?? ''}`,
    DSH_HOME: dshHome,
    TSX_TSCONFIG_PATH: '/agent/dsh/tsconfig.json',
  },
})
child.on('exit', (code, signal) => {
  if (signal !== null) process.exit(1)
  process.exit(code ?? 1)
})
