import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CHOICES, DEFAULTS, KEYS } from '../server/settings/choices'
import { CrewTree } from '../web/src/CrewTree'
import { demoCrew } from '../web/src/demo'
import { initialMode } from '../web/src/DemoPage'
import { MessagePanel, ROW_PX } from '../web/src/MessagePanel'
import { DRAWER_GROUPS, DRAWER_KEYS, DRAWER_ROWS, DRAWER_VIEWS, DrawerForm } from '../web/src/SettingsDrawer'
import { HUES, MIN_CONTRAST, PRESETS, contrastRatio, presetFor, readableOn, themeFor } from '../web/src/theme'
import { clockSeconds } from '../web/src/time'

const BASE = Date.UTC(2026, 0, 1, 12, 0, 0)
const crew = demoCrew(BASE, BASE + 64_000)
const NOW = BASE + 64_000
const tree = (collapse: boolean, preset = PRESETS.default) => renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={collapse} preset={preset} closed={new Set()} onToggle={() => undefined} />)

describe('crew tree', () => {
  it('draws the activity line under the name, with the state word and the age', () => {
    const h = tree(false)
    const row = new RegExp('data-station="worker-8"[^>]*>.*?(?=data-station=|$)', 's').exec(h)![0]
    expect(row).toContain('stopped')
    expect(row).toContain('window closed while running the layout checks')
    expect(row).toContain('now')
  })

  it('hangs each worker off the connector line of its deck, in the identity colour of the deck', () => {
    const h = tree(false)
    expect(h).toContain(`border-left:1px solid ${PRESETS.default.identity[0]}`)
    expect(h).toContain(`border-left:1px solid ${PRESETS.default.identity[2]}`)
  })

  it('shows the idle and finished workers behind one line in collapse mode, and all of them otherwise', () => {
    expect(tree(true)).toContain('+2 idle/done')
    expect(tree(true)).not.toContain('data-station="worker-4"')
    expect(tree(false)).toContain('data-station="worker-4"')
    expect(tree(false)).not.toContain('idle/done')
  })

  it('gives every row a toggle that names its deck and reports its state', () => {
    const h = tree(false)
    expect(h.match(/aria-expanded="true"/g)).toHaveLength(3)
    expect(h).toContain('aria-label="Hide the workers of mate-web"')
  })

  it('keeps the height of a row when the activity line is empty', () => {
    const quiet = { ...crew, firstmate: { ...crew.firstmate, last: '' } }
    const h = renderToStaticMarkup(<CrewTree crew={quiet} now={NOW} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
    expect(h).toContain('white-space:nowrap')
    expect(h.match(/line-height:22px/g)!.length).toBeGreaterThanOrEqual(quiet.decks.length)
  })
})

describe('messages panel', () => {
  const html = (rows: number, messages = crew.messages) => renderToStaticMarkup(<MessagePanel messages={messages} now={NOW} format="dynamic" rows={rows} preset={PRESETS.default} />)

  it('shows as many rows as the setting says, and keeps that height when there are fewer messages', () => {
    expect(html(3).match(/data-message=/g)).toHaveLength(3)
    expect(html(8, crew.messages.slice(0, 2))).toContain(`height:${8 * ROW_PX}px`)
  })

  it('marks an instruction with ▼ and a report with ▲, in the hue of the preset', () => {
    const h = html(15)
    expect(h).toContain(`color:${PRESETS.default.hues.down}" title="instruction"`)
    expect(h).toContain(`color:${PRESETS.default.hues.up}" title="report"`)
  })

  it('says so when there is no message', () => expect(html(5, [])).toContain('no messages'))
})

describe('settings drawer', () => {
  const html = renderToStaticMarkup(<DrawerForm settings={{ ...DEFAULTS, box: '12', style: 'bold' }} mode="light" onChange={() => undefined} />)

  it('has a control for every setting the server stores, each in one group', () => {
    expect([...DRAWER_KEYS].sort()).toEqual([...KEYS].sort())
    for (const k of DRAWER_KEYS) expect(html).toContain(`data-setting="${k}"`)
    expect(DRAWER_KEYS).toHaveLength(new Set(DRAWER_KEYS).size)
  })

  it('draws every group under a header of its own, in the order of the Quarterdeck pane', () => {
    expect(DRAWER_GROUPS.map((g) => g.title)).toEqual(['Appearance', 'Messages', 'Motion', 'Refresh', 'Layout'])
    for (const { id, title } of [...DRAWER_GROUPS, ...DRAWER_VIEWS]) {
      expect(html).toContain(`data-group="${id}"`)
      expect(html).toMatch(new RegExp(`id="group-${id}"[^>]*>${title}<`))
    }
    const at = (id: string) => html.indexOf(`data-group="${id}"`)
    const order = [...DRAWER_GROUPS, ...DRAWER_VIEWS].map((g) => at(g.id))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('puts each control in its group', () => {
    for (const g of DRAWER_GROUPS) {
      const part = html.split(`data-group="${g.id}"`)[1]!.split('data-group=')[0]!
      for (const k of g.keys) expect(part).toContain(`data-setting="${k}"`)
    }
  })

  it('shows a sample of the chosen preset, blink and style', () => {
    expect(html).toContain('data-sample')
    expect(html).toContain('default · blink 2s · 500 ms · bold')
    expect(html).toContain('alpha-mate')
    expect(html).toContain('42m') // the sample log line, in the dynamic time format
    const clock = renderToStaticMarkup(<DrawerForm settings={{ ...DEFAULTS, time: 'clock', preset: 'monochrome' }} mode="light" onChange={() => undefined} />)
    expect(clock).toContain('09:18')
    expect(clock).toContain('monochrome · blink 2s')
  })

  it('lists every symbol of the legend', () => {
    for (const g of ['⎈', '●', '○', '◆', '✖', '✓', '▼', '▲']) expect(html, g).toContain(`data-legend="${g}"`)
    for (const k of ['flight-down', 'flight-up', 'junction', 'lane', 'name-colour']) expect(html, k).toContain(`data-legend="${k}"`)
  })

  it('puts a line of help under every control', () => {
    for (const k of DRAWER_KEYS) expect(html).toContain(DRAWER_ROWS[k].hint.replace("'", '&#x27;'))
  })

  it('offers every choice, with the words of the target, and stores the plain value', () => {
    for (const k of DRAWER_KEYS) for (const v of CHOICES[k]) expect(html).toContain(DRAWER_ROWS[k].show?.(v) ?? v)
    expect(DRAWER_ROWS.style.show!('bold')).toBe('underline')
    expect(DRAWER_ROWS.speed.show!('500')).toBe('500 ms')
    expect(DRAWER_ROWS.preset.show!('colour-blind')).toBe('colour-blind safe')
    expect(DRAWER_ROWS.mode.show!('cap')).toBe('show all') // the stored value stays `cap`
  })

  it('marks the stored preset', () => expect(html).toMatch(/radio-button-wrapper-checked[^>]*>(?:(?!<\/label>).)*default/s))

  it('shows the colour samples of the chosen theme', () => {
    const dark = renderToStaticMarkup(<DrawerForm settings={DEFAULTS} mode="dark" onChange={() => undefined} />)
    expect(dark).toContain(PRESETS.default.hues.working)
    expect(html).toContain(presetFor(PRESETS.default, 'light').hues.working)
  })
})

describe('light and dark', () => {
  it('keeps the dark colours as they are and makes every light colour readable on white', () => {
    expect(presetFor(PRESETS.default, 'dark')).toBe(PRESETS.default)
    for (const p of Object.values(PRESETS)) {
      const light = presetFor(p, 'light')
      for (const h of HUES) expect(contrastRatio(light.hues[h], '#ffffff'), h).toBeGreaterThanOrEqual(MIN_CONTRAST)
      for (const c of light.identity) expect(contrastRatio(c, '#ffffff')).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })

  it('keeps monochrome gray and leaves a colour that already reads alone', () => {
    for (const h of HUES) {
      const c = presetFor(PRESETS.monochrome, 'light').hues[h]
      expect(c.slice(1, 3) === c.slice(3, 5) && c.slice(3, 5) === c.slice(5, 7), h).toBe(true)
    }
    expect(readableOn('#000000')).toBe('#000000')
  })

  it('gives antd a dark and a light algorithm, and starts from the stored choice, then the system', () => {
    expect(themeFor('dark').algorithm).not.toBe(themeFor('light').algorithm)
    expect([initialMode('dark', false), initialMode('light', true), initialMode(null, true), initialMode('x', false)]).toEqual(['dark', 'light', 'dark', 'light'])
  })

  it('writes the time of an update with seconds', () => expect(clockSeconds(new Date(2026, 0, 1, 14, 6, 37).getTime())).toBe('14:06:37'))
})
