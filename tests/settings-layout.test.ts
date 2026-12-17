import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

function around(marker: string, radius = 700): string {
  const at = client.indexOf(marker)
  assert.notEqual(at, -1, marker)
  return client.slice(at, at + radius)
}

describe('settings field width', () => {
  it('expands extra requirements, the report prompt, and the size box to the card', () => {
    assert.match(client, /const areaStyle = \{[\s\S]*?display: 'block',[\s\S]*?width: '100%',[\s\S]*?minWidth: 0,[\s\S]*?maxWidth: '100%'/)
    assert.match(client, /const wideFieldStyle = \{ \.\.\.fieldStyle, display: 'block', width: '100%', minWidth: 0, maxWidth: '100%' \}/)
    assert.match(client, /const stack = \{ display: 'grid', gridTemplateColumns: 'minmax\(0, 1fr\)', gap: '10px', width: '100%', minWidth: 0 \}/)
    assert.match(around("'data-harness-probe-instructions': 'yes'"), /style: \{ \.\.\.areaStyle, marginTop: '8px' \}/)
    assert.match(around("'data-harness-report-prompt': 'yes'"), /style: areaStyle/)
    assert.match(around("'data-harness-token-nodes': 'yes'"), /style: \{ \.\.\.wideFieldStyle, marginTop: '8px' \}/)
    assert.match(around("'data-harness-prompt-preview': 'probe'"), /style: promptStyle/)
    assert.match(around("'data-harness-prompt-preview': 'report'"), /style: promptStyle/)
    const row = around('function row(h, body, control, first)', 900)
    assert.match(row, /width: '100%'/)
    assert.match(row, /minWidth: 0, flex: '1 1 auto', width: '100%'/)
    for (const marker of ["'data-harness-probe-count': 'yes'", "'data-harness-cleanup-days': 'yes'", "'data-harness-cost-cap': 'yes'"]) {
      assert.match(around(marker), /maxWidth: '120px'/)
    }
  })

  it('paints the expanded dock card with an opaque surface in both themes', () => {
    const card = around("'data-harness-dock-card'", 1400)
    assert.match(card, /backgroundColor: 'var\(--dsw-alias-bg-layer-1\)'/)
    assert.match(card, /backgroundImage: 'linear-gradient\(var\(--dsw-alias-card-fill, var\(--dsw-alias-bg-layer-1\)\), var\(--dsw-alias-card-fill, var\(--dsw-alias-bg-layer-1\)\)\)'/)
    assert.match(card, /backdropFilter: 'none'/)
    assert.equal(card.includes('--dsw-specific-menu'), false)
    assert.equal(card.includes('backgroundColor'), true)
  })
})
