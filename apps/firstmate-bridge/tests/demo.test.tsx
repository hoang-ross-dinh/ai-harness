import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppPage, routeOf } from '../web/src/App'
import { HOST_LABEL } from '../web/src/DemoPage'
import { PAGES } from '../web/src/pages'
import { DEMO_HASH, SETTINGS_HASH } from '../web/src/routes'
import { DECKS, DEMO_SECONDS, LINK_BACK_AT, LINK_LOST_AT, REMOTE_DECKS, demoCrew } from '../web/src/demo'
import { crewKey } from '../web/src/live'
import { Animator, rowIds } from '../web/src/motion'
import { COUNTER_STATES, countByState } from '../web/src/view'

const BASE = Date.UTC(2026, 0, 1, 12, 0, 0)
const at = (s: number) => demoCrew(BASE, BASE + s * 1000)
const state = (c: ReturnType<typeof at>, id: string) => [c.firstmate, ...c.decks.flatMap((d) => [d.mate, ...d.workers])].find((s) => s.id === id)!.state

afterEach(() => vi.unstubAllGlobals())

describe('demo crew', () => {
  it('has the firstmate, four decks and all their workers from the first second', () => {
    const c = at(0)
    expect(c.decks.map((d) => d.mate.id)).toEqual(Object.keys(DECKS))
    expect(c.decks.map((d) => d.workers.map((w) => w.id))).toEqual(Object.values(DECKS))
    expect(c.decks.flatMap((d) => [d.mate, ...d.workers]).every((s) => s.state === 'idle')).toBe(true)
  })

  it('plays the scenario: asks, answers, stops, restarts and finishes, over time', () => {
    expect(state(at(34), 'worker-3')).toBe('waiting')
    expect(state(at(34), 'mate-data')).toBe('waiting')
    expect(state(at(40), 'worker-3')).toBe('working')
    expect(state(at(42), 'worker-7')).toBe('stopped')
    expect(state(at(46), 'worker-7')).toBe('working')
    expect(state(at(DEMO_SECONDS), 'mate-data')).toBe('working')
  })

  it('ends with every state on screen, so the counters and the legend all have something to show', () => {
    const c = at(DEMO_SECONDS)
    const counts = countByState(c)
    for (const s of COUNTER_STATES) expect(counts[s], s).toBeGreaterThan(0)
    expect(state(c, 'worker-8')).toBe('stopped')
    expect(state(c, 'worker-5')).toBe('finished')
    expect(state(c, 'worker-10')).toBe('waiting')
    expect(state(c, 'worker-4')).toBe('idle')
  })

  it('gives each agent that reported a readable line, with no raw token in it', () => {
    const c = at(DEMO_SECONDS)
    const all = [c.firstmate, ...c.decks.flatMap((d) => [d.mate, ...d.workers])]
    for (const s of all) {
      expect(s.last.length, s.id).toBeGreaterThan(10)
      expect(s.last, s.id).not.toMatch(/corr=|key=|\[fm-/)
    }
    expect(c.messages.some((m) => m.dir === 'down') && c.messages.some((m) => m.dir === 'up')).toBe(true)
  })

  it('shows a deck as quiet when its last message is old, and a new message wakes it', () => {
    const quiet = at(40).decks.find((d) => d.mate.id === 'mate-docs')!
    expect(BASE + 40_000 - quiet.lastAt!).toBeGreaterThan(10 * 60_000)
    const woke = at(59).decks.find((d) => d.mate.id === 'mate-docs')!
    expect(BASE + 59_000 - woke.lastAt!).toBeLessThan(5_000)
  })

  it('adds newer messages as time passes, newest first', () => {
    // The page keeps the newest 15 messages, so compare the newest ones.
    const [a, b] = [at(10).messages, at(20).messages]
    expect(b[0]!.at).toBeGreaterThan(a[0]!.at)
    expect(b.map((m) => m.at)).toEqual([...b.map((m) => m.at)].sort((x, y) => y - x))
    expect(at(0).messages.every((m) => m.dir === 'up')).toBe(true)
  })

  // The remote deck plays a mirror: its link drops at 30 s, and comes back at 45 s.
  describe('remote deck', () => {
    const remote = (s: number) => at(s).decks.find((d) => d.mate.id === 'mate-remote')!

    it('holds the remote deck mate-remote with two workers', () => {
      expect(REMOTE_DECKS).toEqual(['mate-remote'])
      expect(remote(0)).toMatchObject({ remote: true, link: { state: 'live' } })
      expect(remote(0).workers.map((w) => w.id)).toEqual(['worker-12', 'worker-13'])
    })

    it('keeps the link live before 30 s, lost from 30 s to 45 s and live again at 45 s', () => {
      expect([0, 15, 29].map((s) => remote(s).link)).toEqual([{ state: 'live' }, { state: 'live' }, { state: 'live' }])
      expect(remote(LINK_LOST_AT).link).toEqual({ state: 'lost', at: BASE + LINK_LOST_AT * 1000, reason: 'box unreachable' })
      expect(remote(35).link).toMatchObject({ state: 'lost', reason: 'box unreachable' })
      expect(remote(44).link).toMatchObject({ state: 'lost' })
      expect(remote(LINK_BACK_AT).link).toEqual({ state: 'live' })
      expect(remote(DEMO_SECONDS).link).toEqual({ state: 'live' })
    })

    it('stays live after the scenario has ended, however long the page stays open', () => {
      expect(demoCrew(BASE, BASE + 10 * 60_000).decks.find((d) => d.mate.id === 'mate-remote')!.link).toEqual({ state: 'live' })
    })

    it('shows the workers in their last state while the link is lost, and never as stopped', () => {
      expect(remote(35).workers.map((w) => w.state)).toEqual(['working', 'working'])
      for (const s of [0, 20, 35, 50, DEMO_SECONDS]) expect(remote(s).workers.map((w) => w.state), String(s)).not.toContain('stopped')
      expect(remote(35).mate.state).toBe('working')
    })

    it('shows a worker that is done after the link comes back', () => {
      expect(remote(DEMO_SECONDS).workers.map((w) => w.state)).toEqual(['working', 'idle'])
    })
  })

  it('uses invented names only', () => {
    const c = at(DEMO_SECONDS)
    for (const s of [c.firstmate, ...c.decks.flatMap((d) => [d.mate, ...d.workers])]) expect(s.id).toMatch(/^(firstmate|mate-(data|web|docs|remote)|worker-\d+)$/)
  })

  it('makes the new messages fly on the map, so the demo shows flights and blinks', () => {
    const a = new Animator({ blink: '2s', speed: '500', reduced: false })
    const first = at(0)
    a.ingest(first, rowIds(first, false), BASE)
    const next = at(2)
    a.ingest(next, rowIds(next, false), BASE + 2000)
    expect(a.flights.length).toBeGreaterThan(0)
  })

  it('reads no record and uses no network: it needs neither fetch nor EventSource', () => {
    const boom = () => {
      throw new Error('the demo must not touch the network')
    }
    vi.stubGlobal('fetch', boom)
    vi.stubGlobal('EventSource', boom)
    expect(at(30).messages.length).toBeGreaterThan(0)
  })

  it('imports only the pure crew model, never a reader, a file or a stream', () => {
    const src = readFileSync('web/src/demo.ts', 'utf8')
    const imports = [...src.matchAll(/^import .* from '(.+)'$/gm)].map((m) => m[1])
    expect(imports.sort()).toEqual(['../../server/crew/model', '../../server/crew/types'])
    expect(src).not.toMatch(/\bfetch\(|EventSource|node:fs|readFile/)
    const hook = readFileSync('web/src/useDemo.ts', 'utf8')
    expect(hook).not.toMatch(/\bfetch\(|EventSource|useQuery|startCrewStream|useCrewStream/)
  })
})

describe('the demo page', () => {
  const render = (hash: string) => {
    const qc = new QueryClient()
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <AppPage hash={hash} />
      </QueryClientProvider>,
    )
    return { qc, html }
  }

  it('is chosen by its hash, next to the live page, and `#/settings` opens the panel over the live page', () => {
    expect([DEMO_HASH, '#demo', SETTINGS_HASH, '#/', ''].map((h) => routeOf(PAGES, h).demo)).toEqual([true, true, false, false, false])
  })

  it('shows the invented crew and says it is a demo', () => {
    const { html } = render(DEMO_HASH)
    expect(html).toContain('Demo crew')
    expect(html).toContain(HOST_LABEL)
    expect(html).toContain('Crew map')
    expect(html).toContain('data-station="mate-data"')
    expect(html).not.toContain('Live crew')
    expect(html).toContain('Settings')
  })

  it('registers no crew query in the demo, so it makes no crew request', () => {
    const demo = render(DEMO_HASH)
    expect(demo.qc.getQueryCache().find({ queryKey: crewKey })).toBeUndefined()
    const live = render('#/')
    expect(live.qc.getQueryCache().find({ queryKey: crewKey })).toBeDefined()
    expect(live.html).not.toContain('Demo crew')
  })

  it('opens the crew stream from the live page only, not at start-up', () => {
    expect(readFileSync('web/src/main.tsx', 'utf8')).not.toContain('startCrewStream')
    expect(readFileSync('web/src/LivePage.tsx', 'utf8')).toContain('useCrewStream()')
    for (const f of ['App', 'pages', 'Shell', 'CrewScreen']) expect(readFileSync(`web/src/${f}.tsx`, 'utf8'), f).not.toContain('useCrewStream()')
    expect(readFileSync('web/src/DemoPage.tsx', 'utf8')).not.toMatch(/useCrewStream|useCrew\(|fetchCrew|EventSource/)
  })
})

describe('third-party loads', () => {
  it('the page loads no script, font or style from another host', () => {
    const files = ['web/index.html', 'web/src/App.tsx', 'web/src/theme.ts', 'web/src/motion.ts', 'web/src/demo.ts', 'web/src/DemoPage.tsx', 'web/src/LivePage.tsx', 'web/src/pages.tsx', 'web/src/PageToolbar.tsx', 'web/src/CrewScreen.tsx', 'web/src/Shell.tsx', 'web/src/CrewTree.tsx', 'web/src/MessagePanel.tsx', 'web/src/SettingsPanel.tsx', 'web/src/Legend.tsx', 'web/src/icons.tsx']
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/(src|href)=["']https?:\/\/|@import|url\(\s*["']?https?:|fonts\.googleapis/)
  })
})
