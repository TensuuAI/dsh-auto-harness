import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const packageRoot = fileURLToPath(new URL('..', import.meta.url))

function fixturePath(...segments: string[]): string {
  return join(packageRoot, ...segments)
}

describe('published package layout', () => {
  it('imports the built entry from a real node_modules layout with plain node', (t) => {
    if (!existsSync(fixturePath('dist', 'index.js'))) return t.skip('dist/index.js is missing; run npm run build first')
    const manifest = JSON.parse(readFileSync(fixturePath('package.json'), 'utf8')) as {
      exports: { '.': { types: string, default: string } }
      files: string[]
    }
    assert.equal(manifest.exports['.'].default, './dist/index.js')
    assert.equal(manifest.exports['.'].types, './dist/index.d.ts')
    for (const name of ['dist', 'src', 'locale', 'client.js', 'cordis.patch.yml', 'README.md']) {
      assert.equal(manifest.files.includes(name), true, `files misses ${name}`)
    }
    const fixture = fixturePath('node_modules', '.cache', `package-import-${process.pid}-${Date.now()}`)
    const installed = join(fixture, 'node_modules', '@tensuuai', 'dsh-auto-harness')
    mkdirSync(installed, { recursive: true })
    for (const name of ['package.json', 'dist', 'locale', 'client.js', 'cordis.patch.yml', 'README.md']) {
      cpSync(fixturePath(name), join(installed, name), { recursive: true })
    }
    const script = "const mod = await import('@tensuuai/dsh-auto-harness'); console.log('PACKAGE_IMPORT_OK apply=' + typeof mod.apply + ' config=' + typeof mod.Config + ' pluginName=' + mod.pluginName)"
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: fixture, encoding: 'utf8' })
    assert.equal(run.status, 0, `exit=${run.status} stdout=${run.stdout} stderr=${run.stderr}`)
    assert.equal(run.stdout.includes('PACKAGE_IMPORT_OK apply=function config=function pluginName=dsh-auto-harness-observe'), true, run.stdout)
  })
})
