import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const KEY_NAMES = [
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_API_TOKEN',
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'DSH_DEEPSEEK_API_KEY',
  'DEEPSEEK_API_KEYS',
] as const

function node24(): string {
  const fromEnv = process.env.DSH_NODE
  if (fromEnv !== undefined && existsSync(fromEnv)) return fromEnv
  throw new Error('Node 24 is required to boot DSH. Set DSH_NODE to its executable path.')
}

test('real DSH runtime mounts dsh-auto-harness', { timeout: 240_000 }, async () => {
  const dshRootEnv = process.env.DSH_ROOT
  assert.ok(dshRootEnv, 'Set DSH_ROOT to the DSH repository directory.')
  const dshRoot = resolve(dshRootEnv)
  assert.ok(existsSync(dshRoot), `DSH_ROOT does not exist: ${dshRoot}`)

  const node = node24()
  const addon = join(
    dshRoot,
    'native',
    'system',
    'packages',
    `${process.platform}-${process.arch}`,
    'bin',
    ...(process.platform === 'linux' ? ['glibc'] : []),
    'system.node',
  )
  if (!existsSync(addon)) {
    const built = spawnSync(node, [
      '--import',
      join(dshRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs'),
      join(dshRoot, 'native', 'system', 'scripts', 'build.ts'),
      '--host-addon-only',
    ], {
      cwd: dshRoot,
      stdio: 'inherit',
    })
    assert.equal(built.status, 0)
    assert.equal(existsSync(addon), true)
  }

  const liveProviderKeyPresent = KEY_NAMES.some((name) => {
    const value = process.env[name]
    return value !== undefined && value.length > 0
  })
  assert.equal(liveProviderKeyPresent, false)

  const project = await mkdtemp(join(tmpdir(), 'dsh-auto-harness-'))
  const dshHome = join(project, '.dsh-home')
  const agentsHome = join(project, '.agents-home')
  await mkdir(dshHome, { recursive: true })
  await mkdir(agentsHome, { recursive: true })
  await mkdir(join(project, '.git'), { recursive: true })
  await writeFile(join(project, 'AGENTS.md'), [
    '# Workspace',
    '',
    'INSPECTOR_RULE_TOKEN: never hide a failing test by editing it.',
    '',
  ].join('\n'))

  const tsx = join(dshRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')
  const driver = fileURLToPath(new URL('./dsh-runtime/driver.ts', import.meta.url))
  const env: NodeJS.ProcessEnv = {
    PATH: `${dirname(node)}${delimiter}${process.env.PATH ?? ''}`,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR ?? tmpdir(),
    DSH_HOME: dshHome,
    DSH_AGENTS_HOME: agentsHome,
    DSH_TELEMETRY_DISABLED: '1',
    TSX_TSCONFIG_PATH: join(dshRoot, 'tsconfig.json'),
  }

  const child = spawn(node, ['--import', tsx, driver, project], {
    cwd: project,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => { stdout += chunk })
  child.stderr.on('data', (chunk: string) => { stderr += chunk })
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code) => resolve(code ?? 1))
  })

  try {
    const lines = stdout.trim().split('\n')
    let line: string | undefined
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const item = lines[index]
      if (item !== undefined && item.startsWith('{')) {
        line = item
        break
      }
    }
    assert.ok(line, `driver produced no JSON report\n${stderr}`)
    const report = JSON.parse(line) as {
      ok: boolean
      error?: string
      llm: { mode: string; liveProviderKeyPresent: boolean }
      primary: {
        schemaVersion: number
        requestFrozen: boolean
        messagesFrozen: boolean
        originalFinishKind: string
        probeExecutions: number
        toolCallEvents: number
        probeToolSchema: boolean
        toolCount: number
      }
      telemetry: { rows: string[]; versions: number[] }
      fork: {
        label: string
        inputEqual: boolean
        extendsPrefix: boolean
        prefixHashEqual: boolean
        ok: boolean
        mismatchPaths: string[]
        drift: { path: string; detail: string }[]
        appendedMessageCount: number
        parentEventsAppended: string[]
      }
      inspector: {
        model: string
        isSeeded: boolean
        parentSession: string | null
        origin: string | null
        rulePresent: boolean
        primaryLeaked: boolean
      }
    }
    assert.equal(report.ok, true, `${report.error ?? 'driver failed'}\n${stderr}`)
    assert.equal(exitCode, 0, stderr)
    assert.equal(report.llm.mode, 'local-llm-runtime-adapter')
    assert.equal(report.llm.liveProviderKeyPresent, false)
    assert.equal(report.primary.schemaVersion, 1)
    assert.equal(report.primary.requestFrozen, true)
    assert.equal(report.primary.messagesFrozen, true)
    assert.equal(report.primary.originalFinishKind, 'tool-calls')
    assert.equal(report.primary.probeExecutions, 1)
    assert.equal(report.primary.toolCallEvents, 1)
    assert.equal(report.primary.probeToolSchema, true)
    assert.ok(report.primary.toolCount > 1)
    assert.ok(report.telemetry.rows.includes('snapshot'))
    assert.ok(report.telemetry.rows.includes('tool_call'))
    assert.deepEqual(report.telemetry.versions, [1])
    assert.equal(report.fork.label, 'prefix-extension')
    assert.equal(report.fork.inputEqual, false)
    assert.equal(report.fork.extendsPrefix, true)
    assert.equal(report.fork.prefixHashEqual, false)
    assert.equal(report.fork.ok, true)
    assert.equal(report.fork.appendedMessageCount, 4)
    assert.deepEqual(report.fork.mismatchPaths, [])
    assert.deepEqual(report.fork.parentEventsAppended, [])
    assert.ok(report.telemetry.rows.includes('fidelity'))
    assert.equal(report.inspector.model, 'inspector-model-b')
    assert.equal(report.inspector.isSeeded, false)
    assert.equal(report.inspector.parentSession, null)
    assert.equal(report.inspector.origin, null)
    assert.equal(report.inspector.rulePresent, true)
    assert.equal(report.inspector.primaryLeaked, false)
  } finally {
    await rm(project, { recursive: true, force: true })
  }
})
