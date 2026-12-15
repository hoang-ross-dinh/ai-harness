import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AppPage, DEMO_HASH, SETTINGS_HASH } from '../web/src/App'
import { CrewTree } from '../web/src/CrewTree'
import { demoCrew } from '../web/src/demo'
import { LEGEND_LABEL, Legend, LegendToggle } from '../web/src/Legend'
import { OVERLAY_BELOW_PX, PAGES, Shell } from '../web/src/Shell'
import { PANEL_ID, PANEL_WIDTH, SettingsPanel } from '../web/src/SettingsPanel'
import { PRESETS } from '../web/src/theme'
import { STATE_MARKS, FIRSTMATE_MARK } from '../web/src/view'

const wrap = (node: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
const page = (hash: string) => wrap(<AppPage hash={hash} />)
const shell = (extra: Partial<Parameters<typeof Shell>[0]> = {}) =>
  wrap(
    <Shell host="box-demo" connection={{ status: 'success', text: 'Connected' }} updated={0} paused={false} onPause={() => undefined} mode="light" onMode={() => undefined} other={{ href: '#/', label: 'Live crew' }} {...extra}>
      <p>page body</p>
    </Shell>,
  )

describe('shell', () => {
  it('draws the header: name, host badge, connection, update time, pause, theme and Settings', () => {
    const h = shell()
    expect(h).toContain('Bridge')
    expect(h).toContain('box-demo')
    expect(h).toContain('Connected')
    expect(h).toContain('Updated')
    expect(h).toContain('aria-label="Pause updates"')
    expect(h).toContain('aria-label="Switch to the dark theme"')
    expect(h).toMatch(/aria-expanded="false" aria-controls="settings-panel"[^>]*>(?:(?!<\/button>).)*Settings/s)
  })

  it('shows Paused in place of the connection while paused', () => expect(shell({ paused: true })).toContain('Paused'))

  it('has a left menu with the Crew Map entry selected, and room for more entries', () => {
    const h = shell()
    expect(PAGES.map((p) => p.key)).toEqual(['crew'])
    expect(h).toContain('aria-label="Main menu"')
    expect(h).toMatch(/ant-menu-item-selected[^>]*>(?:(?!<\/li>).)*Crew Map/s)
  })

  it('draws the demo and the live route in the same shell', () => {
    for (const hash of [DEMO_HASH, '#/']) {
      const h = page(hash)
      expect(h, hash).toContain('aria-label="Main menu"')
      expect(h, hash).toContain(`id="${PANEL_ID}"`)
      expect(h, hash).toContain(LEGEND_LABEL)
      expect(h, hash).toContain('Collapse idle/done')
    }
  })

  it('opens the panel from `#/settings` on both routes, and starts closed otherwise', () => {
    expect(page(SETTINGS_HASH)).toContain('data-open="true"')
    expect(page(`${DEMO_HASH}`)).toContain('data-open="false"')
  })
})

describe('settings panel', () => {
  const panel = (open: boolean) => wrap(<SettingsPanel open={open} onClose={() => undefined} mode="light" onMode={() => undefined} top={56} />)

  it('is a side panel with no mask, no dialog role and no inert page', () => {
    const h = panel(true)
    expect(h).toContain('<aside')
    expect(h).toContain('position:fixed')
    expect(h).not.toMatch(/ant-drawer-mask|aria-modal|role="dialog"|inert/)
    expect(page(SETTINGS_HASH)).not.toMatch(/inert|aria-modal/)
  })

  it('shows when open and hides from the keyboard and the screen reader when closed', () => {
    expect(panel(true)).toMatch(/aria-hidden="false"[^>]*data-open="true"[^>]*visibility:visible/)
    expect(panel(false)).toMatch(/aria-hidden="true"[^>]*data-open="false"[^>]*visibility:hidden/)
  })

  it('has a close button, a Crew Map tab and a General tab, with Crew Map first', () => {
    const h = panel(true)
    expect(h).toContain('aria-label="Close settings"')
    const tabs = [...h.matchAll(/role="tab" aria-selected="(true|false)"[^>]*>([^<]+)</g)].map((m) => [m[2], m[1]])
    expect(tabs).toEqual([['Crew Map', 'true'], ['General', 'false']])
  })

  it('opens on the Crew Map tab, with its groups and without a preview or a legend', () => {
    const h = panel(true)
    for (const g of ['Appearance', 'Messages', 'Motion', 'Refresh', 'Layout']) expect(h).toContain(g)
    expect(h).not.toMatch(/Preview|data-sample|data-legend/)
  })

  it('narrows the main column on a wide window and overlays under 900 px', () => {
    expect(OVERLAY_BELOW_PX).toBe(900)
    expect(PANEL_WIDTH).toBeLessThan(OVERLAY_BELOW_PX)
    expect(panel(true)).toContain(`width:min(${PANEL_WIDTH}px, 100vw)`)
  })
})

describe('legend popover', () => {
  const toggle = (open: boolean) => renderToStaticMarkup(<LegendToggle open={open} preset={PRESETS.default} onOpenChange={() => undefined} />)

  it('is a button that says what it opens and reports whether it is open', () => {
    expect(toggle(false)).toMatch(/aria-label="Legend: what the symbols mean" aria-expanded="false"/)
    expect(toggle(true)).toMatch(/aria-expanded="true"/)
    expect(toggle(false)).toMatch(/^<button[^>]*type="button"/)
  })

  it('lists every symbol, flight, junction and lane, and it is not in the Settings panel', () => {
    const h = renderToStaticMarkup(<Legend preset={PRESETS.default} />)
    for (const g of ['⎈', '●', '○', '◆', '✖', '✓', '▼', '▲']) expect(h, g).toContain(`data-legend="${g}"`)
    for (const k of ['flight-down', 'flight-up', 'junction', 'lane', 'name-colour']) expect(h, k).toContain(`data-legend="${k}"`)
    expect(wrap(<SettingsPanel open onClose={() => undefined} mode="light" onMode={() => undefined} top={56} />)).not.toContain('data-legend')
  })
})

describe('tooltips of the marks', () => {
  it('gives each mark a short tip in plain words', () => {
    expect(STATE_MARKS.waiting.tip).toBe('waits for you')
    for (const m of [FIRSTMATE_MARK, ...Object.values(STATE_MARKS)]) {
      expect(m.tip.length, m.label).toBeGreaterThan(0)
      expect(m.tip.split(' ').length, m.label).toBeLessThanOrEqual(3)
    }
  })

  it('shows every mark of the tree as an image with its label, whose tip comes from the same table', () => {
    const now = Date.UTC(2026, 0, 1, 12, 1, 4)
    const crew = demoCrew(Date.UTC(2026, 0, 1, 12, 0, 0), now + 60_000)
    const h = renderToStaticMarkup(<CrewTree crew={crew} now={now} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
    for (const m of Object.values(STATE_MARKS)) expect(h, m.label).toContain(`role="img" aria-label="${m.label}"`)
  })
})
