import assert from 'node:assert/strict'
import { cacheHitRate } from '../src/usage/cacheHitRate.ts'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

function node24(): string {
  const fromEnv = process.env.DSH_NODE
  if (fromEnv !== undefined && existsSync(fromEnv)) return fromEnv
  const fallback = join(homedir(), 'node24', 'bin', 'node')
  if (existsSync(fallback)) return fallback
  throw new Error('Node 24 is required to boot DSH. Set DSH_NODE or install it at ~/node24.')
}

test('cache hit rate divides cache reads by the prompt total', () => {
  assert.equal(cacheHitRate(1991, 0, 0), 0)
  assert.equal(cacheHitRate(223, 1920, 0), 1920 / 2143)
  assert.equal(cacheHitRate(10, null, 0), null)
  assert.equal(cacheHitRate(null, 0, 0), null)
})

test('cache bench exits with the missing key names and does not call the network', { timeout: 120_000 }, async () => {
  const overlay = readFileSync(fileURLToPath(new URL('./cache-bench/overlay.patch.yml', import.meta.url)), 'utf8')
  assert.match(overlay, /id: deepseek-account\n {2}disabled: false/)
  assert.equal(overlay.includes('harness-local'), false)
  assert.equal(overlay.includes('llm-deepseek'), false)

  const home = await mkdtemp(join(tmpdir(), 'dsh-cache-missing-'))
  await mkdir(home, { recursive: true })
  const node = node24()
  const tsx = '/agent/dsh/node_modules/tsx/dist/esm/index.mjs'
  const script = fileURLToPath(new URL('./cache-bench/run.ts', import.meta.url))
  const env: NodeJS.ProcessEnv = {
    PATH: `${join(homedir(), 'node24', 'bin')}${delimiter}${process.env.PATH ?? ''}`,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR ?? tmpdir(),
    DSH_HOME: home,
    TSX_TSCONFIG_PATH: '/agent/dsh/tsconfig.json',
  }
  const child = spawn(node, ['--import', tsx, script], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => { stdout += chunk })
  child.stderr.on('data', (chunk: string) => { stderr += chunk })
  const status = await new Promise<number | null>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', resolve)
  })
  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.deepEqual(stderr.trim().split('\n'), ['DEEPSEEK_API_KEY', 'DEEPSEEK_API_TOKEN'])
})
