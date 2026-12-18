import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { createContext, Script } from 'node:vm'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  name: string
  exports: { './client': string }
  dsh: { client: { platform: string } }
}

function clientSource(): string {
  return readFileSync(new URL('../client.js', import.meta.url), 'utf8')
}

describe('client module registration', () => {
  it('registers the browser factory under the package name', () => {
    const match = /window\.__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/.exec(clientSource())
    assert.notEqual(match, null)
    assert.equal(match?.[1], manifest.name)
    assert.equal(manifest.exports['./client'], './client.js')
    assert.equal(manifest.dsh.client.platform, 'web')
  })

  it('keeps the settings.section and conversation.composer.dock slot ids and the bundle row id', () => {
    const source = clientSource()
    for (const slot of ['settings.section', 'conversation.composer.dock']) {
      assert.match(source, new RegExp(`name: '${slot.replaceAll('.', '\\.')}',\\s*id: 'dsh-auto-harness'`))
    }
    assert.match(readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8'), /-\s+id: dsh-auto-harness\b/)
  })

  it('can evaluate the browser artifact twice in one realm without a global binding conflict', () => {
    const ids: string[] = []
    const context = createContext({
      window: { __ModuleLoader__: { load(registration: { id: string }) { ids.push(registration.id) } } },
    })
    const script = new Script(`${clientSource()};\n`, { filename: 'client.js' })
    script.runInContext(context)
    assert.deepEqual(ids, [manifest.name])
    assert.doesNotThrow(() => script.runInContext(context))
    assert.deepEqual(ids, [manifest.name, manifest.name])
  })
})
