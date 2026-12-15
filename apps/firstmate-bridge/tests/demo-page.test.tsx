import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CHOICES, DEFAULTS, KEYS } from '../server/settings/choices'
import { CrewTree, WORKER_INDENT } from '../web/src/CrewTree'
import { demoCrew } from '../web/src/demo'
import { initialMode } from '../web/src/useMode'
import { MessagePanel, ROW_PX } from '../web/src/MessagePanel'
import { CREW_GROUPS, CrewMapTab, GeneralTab, SETTING_KEYS, SETTING_ROWS } from '../web/src/SettingsPanel'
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

  it('indents the worker list of each mate by 28 px', () => {
    expect(WORKER_INDENT).toBe(28)
    expect(tree(false).match(/data-branch="[^"]*" style="[^"]*margin-left:28px/g)).toHaveLength(3)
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

describe('settings panel: Crew Map tab', () => {
  const html = renderToStaticMarkup(<CrewMapTab settings={{ ...DEFAULTS, box: '12', style: 'bold' }} mode="light" onChange={() => undefined} />)

  it('has a control for every setting the server stores, each in one group', () => {
    expect([...SETTING_KEYS].sort()).toEqual([...KEYS].sort())
    expect(SETTING_KEYS).toHaveLength(new Set(SETTING_KEYS).size)
    for (const k of SETTING_KEYS) expect(html).toContain(`data-setting="${k}"`)
  })

  it('draws the groups in order, each under a header of its own, with its controls inside', () => {
    expect(CREW_GROUPS.map((g) => g.title)).toEqual(['Appearance', 'Messages', 'Motion', 'Refresh', 'Layout'])
    const at = CREW_GROUPS.map((g) => html.indexOf(`data-group="${g.id}"`))
    expect(at).toEqual([...at].sort((a, b) => a - b))
    for (const g of CREW_GROUPS) {
      expect(html).toMatch(new RegExp(`id="group-${g.id}"[^>]*>${g.title}<`))
      const part = html.split(`data-group="${g.id}"`)[1]!.split('data-group=')[0]!
      for (const k of g.keys) expect(part).toContain(`data-setting="${k}"`)
    }
  })

  it('has no preview and no sample section', () => {
    expect(html).not.toMatch(/data-sample|Preview|Replay blink/i)
    expect(html).not.toContain('data-legend')
  })

  it('puts a line of help under every control', () => {
    for (const k of SETTING_KEYS) expect(html).toContain(SETTING_ROWS[k].hint.replace("'", '&#x27;'))
  })

  it('offers every choice, with the words of the target, and stores the plain value', () => {
    for (const k of SETTING_KEYS.filter((k) => k !== 'mode')) for (const v of CHOICES[k]) expect(html).toContain(SETTING_ROWS[k].show?.(v) ?? v)
    expect(SETTING_ROWS.style.show!('bold')).toBe('underline')
    expect(SETTING_ROWS.speed.show!('500')).toBe('500 ms')
    expect(SETTING_ROWS.preset.show!('colour-blind')).toBe('colour-blind safe')
  })

  it('shows Collapse idle/done as a switch that is on for `collapse` and off for `cap`', () => {
    const sw = (mode: 'collapse' | 'cap') => renderToStaticMarkup(<CrewMapTab settings={{ ...DEFAULTS, mode }} mode="light" onChange={() => undefined} />).split('data-setting="mode"')[1]!
    expect(sw('collapse')).toMatch(/role="switch"[^>]*aria-checked="true"/)
    expect(sw('cap')).toMatch(/role="switch"[^>]*aria-checked="false"/)
  })

  it('marks the stored preset', () => expect(html).toMatch(/radio-button-wrapper-checked[^>]*>(?:(?!<\/label>).)*default/s))

  it('shows the colour samples of the chosen theme', () => {
    const dark = renderToStaticMarkup(<CrewMapTab settings={DEFAULTS} mode="dark" onChange={() => undefined} />)
    expect(dark).toContain(PRESETS.default.hues.working)
    expect(html).toContain(presetFor(PRESETS.default, 'light').hues.working)
  })
})

describe('settings panel: General tab', () => {
  it('holds the page theme and marks the current one', () => {
    const html = renderToStaticMarkup(<GeneralTab mode="dark" onMode={() => undefined} />)
    expect(html).toContain('data-setting="theme"')
    expect(html).toContain('Page theme')
    expect(html).toMatch(/segmented-item-selected[^>]*>(?:(?!<\/label>).)*Dark/s)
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
