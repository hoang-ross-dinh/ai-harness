import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Children, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { AppPage, routeOf } from '../web/src/App'
import { CrewTree } from '../web/src/CrewTree'
import { demoCrew } from '../web/src/demo'
import { LEGEND_LABEL, Legend, LegendToggle } from '../web/src/Legend'
import { PageActions, PageStatus, type PageActionsProps } from '../web/src/PageToolbar'
import { PAGES } from '../web/src/pages'
import { CREW_HASH, DEMO_HASH, SETTINGS_HASH } from '../web/src/routes'
import { OVERLAY_BELOW_PX, PageBody, Shell, type PageDef } from '../web/src/Shell'
import { CrewSettingsTab, PANEL_ID, PANEL_WIDTH, SettingsPanel, type SettingsTabDef } from '../web/src/SettingsPanel'
import { PRESETS } from '../web/src/theme'
import { STATE_MARKS, FIRSTMATE_MARK } from '../web/src/view'

const wrap = (node: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
const page = (hash: string, pages: readonly PageDef[] = PAGES) => wrap(<AppPage hash={hash} pages={pages} />)
const shell = (extra: Partial<Parameters<typeof Shell>[0]> = {}) =>
  wrap(
    <Shell pages={PAGES} pageKey="crew" host="box-demo" mode="light" onMode={() => undefined} {...extra}>
      <PageBody>
        <p>page body</p>
      </PageBody>
    </Shell>,
  )
const headerOf = (h: string) => /<header.*?<\/header>/s.exec(h)![0]

// A second page, to show that the shell needs no change for it. Its tab is a stand-in.
const BOARD_ROUTE = '#/board'
const BoardTab = () => <p>board tab body</p>
const board: PageDef = { key: 'board', label: 'Live Board', icon: <span>b</span>, hash: BOARD_ROUTE, Page: () => <p>board page body</p>, SettingsTab: BoardTab }
const TWO_PAGES = [...PAGES, board]
const tabsOf = (h: string) => [...h.matchAll(/role="tab" aria-selected="(true|false)"[^>]*>([^<]+)</g)].map((m) => [m[2], m[1]])

describe('shell', () => {
  it('draws only the global items in the header: name, host badge, theme and Settings', () => {
    const header = headerOf(shell())
    expect(header).toContain('Bridge')
    expect(header).toContain('box-demo')
    expect(header).toContain('aria-label="Switch to the dark theme"')
    expect(header).toMatch(/aria-expanded="false" aria-controls="settings-panel"[^>]*>(?:(?!<\/button>).)*Settings/s)
    expect(header.match(/<button/g)).toHaveLength(2)
    for (const gone of ['Connected', 'Updated', 'Pause updates', 'Demo crew', 'Live crew', 'Paused']) expect(header, gone).not.toContain(gone)
  })

  it('has a left menu with the Crew Map entry selected', () => {
    const h = shell()
    expect(PAGES.map((p) => p.key)).toEqual(['crew', 'tasks'])
    expect(h).toContain('aria-label="Main menu"')
    expect(h).toMatch(/ant-menu-item-selected[^>]*>(?:(?!<\/li>).)*Crew Map/s)
  })

  it('draws the demo and the live route in the same shell', () => {
    for (const hash of [DEMO_HASH, CREW_HASH]) {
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

describe('page list', () => {
  it('builds the menu from the list: one link to the route of each page, the open page selected', () => {
    const h = page(BOARD_ROUTE, TWO_PAGES)
    expect(h).toMatch(/<a href="#\/">Crew Map<\/a>/)
    expect(h).toMatch(/ant-menu-item-selected[^>]*>(?:(?!<\/li>).)*Live Board/s)
    expect(h).not.toMatch(/ant-menu-item-selected[^>]*>(?:(?!<\/li>).)*Crew Map/s)
  })

  it('picks the page from the hash through the list, with the first page as the default', () => {
    expect(routeOf(TWO_PAGES, BOARD_ROUTE)).toMatchObject({ demo: false, page: { key: 'board' } })
    expect(routeOf(TWO_PAGES, DEMO_HASH)).toMatchObject({ demo: true, page: { key: 'crew' } })
    expect(routeOf(TWO_PAGES, '#/nowhere')).toMatchObject({ demo: false, page: { key: 'crew' } })
    expect(routeOf(TWO_PAGES, BOARD_ROUTE.replace('#/', '#')).page.key).toBe('crew') // a page with no demo route has no short form
  })

  it('shows a second page, its menu entry and its settings tab with no change to the shell', () => {
    const h = page(BOARD_ROUTE, TWO_PAGES)
    expect(h).toContain('board page body')
    expect(h).not.toContain('Crew map') // the card title of the other page
    expect(tabsOf(h)).toEqual([['Live Board', 'true'], ['General', 'false']])
    expect(h).toContain('board tab body')
  })

  it('keeps the tab of another page out of the panel', () => {
    expect(tabsOf(page(CREW_HASH, TWO_PAGES))).toEqual([['Crew Map', 'true'], ['General', 'false']])
    expect(page(CREW_HASH, TWO_PAGES)).not.toContain('board tab body')
  })
})

describe('page toolbar', () => {
  const props: PageActionsProps = { demo: false, routes: { live: CREW_HASH, demo: DEMO_HASH }, onRoute: () => undefined, paused: false, onPause: () => undefined }
  const status = { connection: { status: 'success' as const, text: 'Connected' }, updated: 0, paused: false }
  const actions = (extra: Partial<PageActionsProps> = {}) => renderToStaticMarkup(<PageActions {...props} {...extra} />)
  // The elements the actions return, so a test can call a handler without a browser.
  const children = (extra: Partial<PageActionsProps> = {}) => Children.toArray((PageActions({ ...props, ...extra }) as ReactElement<{ children: React.ReactNode }>).props.children) as ReactElement<Record<string, (...a: unknown[]) => void>>[]

  it('holds the Live/Demo switch and the pause button as one group of actions, and the status apart', () => {
    const h = actions()
    expect(h).toContain('role="toolbar"')
    expect(h).toContain('aria-label="Data source"')
    expect(h).toContain('aria-label="Pause updates"')
    expect(h).not.toMatch(/Connected|Updated/)
    const s = renderToStaticMarkup(<PageStatus {...status} />)
    expect(s).toContain('Connected')
    expect(s).toContain('Updated')
  })

  it('draws Live and Demo as a segmented control with arrow keys, and marks the open one', () => {
    const live = actions()
    expect(live.match(/type="radio"/g)).toHaveLength(2) // radios move with the arrow keys
    expect(live).toMatch(/segmented-item-selected[^>]*>(?:(?!<\/label>).)*Live/s)
    expect(actions({ demo: true })).toMatch(/segmented-item-selected[^>]*>(?:(?!<\/label>).)*Demo/s)
  })

  it('changes only the route: Demo goes to the demo route and Live back to the live route', () => {
    const onRoute = vi.fn()
    children({ onRoute })[0]!.props.onChange!('demo')
    children({ onRoute, demo: true })[0]!.props.onChange!('live')
    expect(onRoute.mock.calls).toEqual([[DEMO_HASH], [CREW_HASH]])
  })

  it('pauses with the button, names it for what it does next and shows Paused in place of the connection', () => {
    const onPause = vi.fn()
    children({ onPause })[1]!.props.onClick!()
    expect(onPause).toHaveBeenCalledOnce()
    expect(actions({ paused: true })).toContain('aria-label="Resume updates"')
    expect(actions({ paused: true })).toContain('aria-pressed="true"')
    const s = renderToStaticMarkup(<PageStatus {...status} paused />)
    expect(s).toContain('Paused')
    expect(s).not.toContain('Connected')
  })

  it('lays the card header out in two rows: title and actions with the legend button, then status, counters and the collapse switch', () => {
    for (const hash of [CREW_HASH, DEMO_HASH]) {
      const h = page(hash)
      const at = ['Crew map', 'role="toolbar"', LEGEND_LABEL, 'data-status', 'Updated', 'Collapse idle/done'].map((t) => h.indexOf(t))
      expect(at, hash).toEqual([...at].sort((a, b) => a - b))
      expect(at.every((n) => n >= 0)).toBe(true)
      expect(h.slice(h.indexOf('role="toolbar"')).split('data-status')[0], hash).toContain(LEGEND_LABEL) // the legend button is an action of row 1
      expect(headerOf(h), hash).not.toContain('role="toolbar"')
    }
  })

  it('says Connecting on the live page and Demo crew on the demo page, in the status', () => {
    expect(page(CREW_HASH)).toContain('Connecting')
    expect(page(CREW_HASH)).not.toContain('Demo crew')
    expect(page(DEMO_HASH)).toContain('Demo crew')
  })
})

describe('settings panel', () => {
  const crewTab: SettingsTabDef = { key: 'crew', label: 'Crew Map', Tab: CrewSettingsTab }
  const panel = (open: boolean, tabs: readonly SettingsTabDef[] = [crewTab]) => wrap(<SettingsPanel open={open} onClose={() => undefined} mode="light" onMode={() => undefined} top={56} tabs={tabs} />)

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
    expect(tabsOf(h)).toEqual([['Crew Map', 'true'], ['General', 'false']])
  })

  it('puts the tab of the open page first and General last, and has no Live/Demo control', () => {
    const h = panel(true, [{ key: 'board', label: 'Live Board', Tab: BoardTab }])
    expect(tabsOf(h)).toEqual([['Live Board', 'true'], ['General', 'false']])
    expect(panel(true)).not.toMatch(/Data source|Demo/)
  })

  it('opens on the Crew Map tab, with its groups and without a preview or a legend', () => {
    const h = panel(true)
    for (const g of ['Appearance', 'Messages', 'Motion', 'Refresh']) expect(h).toContain(g)
    expect(h).not.toContain('Layout')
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
    for (const g of ['⎈', '●', '○', '◆', '✖', '✓', '⚠', '▼', '▲']) expect(h, g).toContain(`data-legend="${g}"`)
    for (const k of ['flight-down', 'flight-up', 'junction', 'lane', 'name-colour']) expect(h, k).toContain(`data-legend="${k}"`)
    expect(wrap(<SettingsPanel open onClose={() => undefined} mode="light" onMode={() => undefined} top={56} tabs={[]} />)).not.toContain('data-legend')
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
