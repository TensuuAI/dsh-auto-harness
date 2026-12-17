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

  it('matches the native session stats dialog on the expanded dock card', () => {
    const card = around("'data-harness-dock-card'", 4500)
    assert.match(card, /padding: '16px'/)
    assert.match(card, /border: 0/)
    assert.match(card, /borderRadius: 'var\(--dsw-radius-lg\)'/)
    assert.match(card, /background: 'var\(--dsw-specific-menu\)'/)
    assert.match(card, /backdropFilter: 'var\(--dsw-menu-backdrop-filter\)'/)
    assert.match(card, /WebkitBackdropFilter: 'var\(--dsw-menu-backdrop-filter\)'/)
    assert.match(card, /'--dsw-elevation-stroke-color': 'var\(--dsw-alias-border-l1\)'/)
    assert.match(card, /boxShadow: 'var\(--dsw-elevation-prominent\)'/)
    assert.match(card, /color: 'var\(--dsw-alias-label-secondary\)'/)
    assert.match(card, /fontSize: '12px'/)
    assert.match(card, /lineHeight: '18px'/)
    assert.match(card, /minWidth: 'min\(300px, calc\(100vw - 24px\)\)'/)
    assert.match(card, /maxWidth: 'min\(440px, calc\(100vw - 24px\)\)'/)
    assert.match(card, /data-harness-dock-title/)
    assert.match(card, /gap: '16px'/)
    assert.match(card, /marginBottom: '8px'/)
    assert.match(card, /fontWeight: 500/)
    assert.match(card, /data-harness-dock-rule/)
    assert.match(card, /marginBottom: '10px'/)
    assert.match(card, /borderTop: '0\.5px solid var\(--dsw-alias-border-l2\)'/)
    assert.match(card, /data-harness-dock-details/)
    assert.match(card, /gridTemplateColumns: 'minmax\(76px, auto\) minmax\(0, 1fr\)'/)
    assert.match(card, /gap: '6px 16px'/)
    assert.match(card, /fontVariantNumeric: 'tabular-nums'/)
    assert.match(card, /textAlign: 'right'/)
    assert.equal(card.includes('--dsw-alias-card-fill'), false)
    assert.equal(card.includes("backdropFilter: 'none'"), false)
  })
})
