import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Crew, Message, Station } from '../server/crew/types'
import { CrewTree, WorkerStatsLine } from '../web/src/CrewTree'
import { COLLAPSED_BY_DEFAULT, demoCrew } from '../web/src/demo'
import { rowIds } from '../web/src/motion'
import { PRESETS } from '../web/src/theme'
import { flipFold, foldOf, openForMessages, quietDecks, statsText, workerStats } from '../web/src/view'

const w = (...states: string[]) => states.map((state) => ({ state })) as Station[]

describe('stats line', () => {
  it('counts the states in the order of the counters and leaves out the states with no worker', () => {
    expect(statsText(w('idle', 'finished', 'working', 'stopped', 'working', 'working', 'finished'))).toBe('7 workers: 3 working, 1 stopped, 2 done, 1 idle')
    expect(statsText(w('waiting', 'working'))).toBe('2 workers: 1 working, 1 waiting')
    expect(workerStats(w('idle')).counts).toEqual([{ state: 'idle', n: 1 }])
  })

  it('says `1 worker` for one and `workers` for the rest', () => {
    expect(statsText(w('working'))).toBe('1 worker: 1 working')
    expect(statsText(w('working', 'working'))).toBe('2 workers: 2 working')
  })

  it('reads `0 workers` for a mate with no worker, with no colon after it', () => expect(statsText([])).toBe('0 workers'))

  it('draws the mark of each state in the colour of the preset, and no mark for a zero count', () => {
    const h = renderToStaticMarkup(<WorkerStatsLine workers={w('working', 'working', 'stopped')} preset={PRESETS.default} />)
    expect(h).toContain('3 workers:')
    expect(h).toContain(`color:${PRESETS.default.hues.working}`)
    expect(h).toMatch(/data-stat="stopped"[^>]*>.*?✖.*?1 stopped/s)
    expect(h).not.toContain('data-stat="waiting"')
  })
})

describe('fold of a second mate', () => {
  const now = Date.UTC(2026, 0, 1, 12, 1, 4)
  const crew = demoCrew(Date.UTC(2026, 0, 1, 12, 0, 0), now)
  const tree = (collapse: boolean, closed: readonly string[] = COLLAPSED_BY_DEFAULT) => renderToStaticMarkup(<CrewTree crew={crew} now={now} collapse={collapse} preset={PRESETS.default} closed={new Set(closed)} onToggle={() => undefined} />)
  const deck = (h: string, id: string) => h.split(`data-deck="${id}"`)[1]!.split('data-deck=')[0]!

  it('opens with one demo mate folded and the others open', () => {
    const h = tree(true)
    expect(COLLAPSED_BY_DEFAULT).toEqual(['mate-data'])
    expect(deck(h, 'mate-data')).toContain('aria-expanded="false"')
    expect(deck(h, 'mate-web')).toContain('aria-expanded="true"')
    expect(deck(h, 'mate-docs')).toContain('aria-expanded="true"')
  })

  it('replaces the workers of a folded mate with its stats line', () => {
    const d = deck(tree(true), 'mate-data')
    expect(d).toContain('5 workers:')
    expect(d).toContain('3 working')
    expect(d).not.toContain('data-station="worker-1"')
    expect(d).not.toContain('idle/done')
    expect(d).toContain('aria-label="Show the workers of mate-data"')
  })

  it('counts every worker, whatever the Collapse idle/done switch hides', () => {
    expect(deck(tree(false), 'mate-data')).toContain('5 workers:')
    expect(deck(tree(true), 'mate-data')).toContain('5 workers:')
  })

  it('shows no stats line on an open mate, and the switch still decides its idle/done line', () => {
    expect(deck(tree(true), 'mate-web')).not.toContain('data-stats')
    expect(deck(tree(true), 'mate-docs')).toContain('+1 idle/done')
    expect(deck(tree(false), 'mate-docs')).not.toContain('idle/done')
    expect(deck(tree(false), 'mate-docs')).toContain('data-station="worker-11"')
    expect(tree(true, [])).not.toContain('data-stats')
  })

  it('makes the toggle a native button, so Enter and Space press it', () => {
    expect(tree(true)).toMatch(/<button type="button" aria-expanded="false" aria-label="Show the workers of mate-data"/)
  })

  it('gives the workers of a folded mate no row, so a flight walks only the rows that are drawn', () => {
    const open = rowIds(crew, true)
    const shut = rowIds(crew, true, new Set(COLLAPSED_BY_DEFAULT))
    expect(open).toContain('worker-1')
    expect(shut).not.toContain('worker-1')
    expect(shut).toContain('mate-data')
    for (const id of shut) expect(tree(true)).toContain(`data-station="${id}"`)
  })
})

describe('fold state', () => {
  it('flips one id and never changes the sets it is given', () => {
    const f = foldOf(['a'])
    expect([...flipFold(f, 'b').closed].sort()).toEqual(['a', 'b'])
    expect([...flipFold(f, 'a').closed]).toEqual([])
    expect([...f.closed]).toEqual(['a'])
    expect(f.byHand.size).toBe(0)
  })

  it('remembers a fold by hand, and forgets it when the person opens the mate again', () => {
    const folded = flipFold(foldOf(), 'a')
    expect(folded.byHand.has('a')).toBe(true)
    expect(flipFold(folded, 'a').byHand.has('a')).toBe(false)
  })

  const station = (id: string, state: Station['state'] = 'idle'): Station => ({ id, name: id, state, reason: null, lastAt: null, last: '' })
  const msg = (id: string, from: string, to: string): Message => ({ id, at: 1, from, to, fromRole: 'fm', toRole: 'w', dir: 'down', text: 'x' })
  const crewWith = (messages: Message[]): Crew => ({ firstmate: station('firstmate'), decks: [{ mate: station('m1'), workers: [station('w1')], lastAt: null }, { mate: station('m2'), workers: [station('w2')], lastAt: null }], messages }) as Crew

  it('learns the ids at the first call and opens nothing, so old history never opens a mate', () => {
    const f = foldOf(['m1'])
    const r = openForMessages(f, crewWith([msg('old', 'firstmate', 'm1')]), undefined)
    expect(r.fold).toBe(f)
    expect([...r.seen]).toEqual(['old'])
  })

  it('opens a folded mate on a new message to the mate or to one of its workers', () => {
    const seen = new Set(['old'])
    const toMate = openForMessages(foldOf(['m1', 'm2']), crewWith([msg('new', 'firstmate', 'm1'), msg('old', 'firstmate', 'm2')]), seen)
    expect([...toMate.fold.closed]).toEqual(['m2'])
    const fromWorker = openForMessages(foldOf(['m1', 'm2']), crewWith([msg('new', 'w2', 'm2')]), seen)
    expect([...fromWorker.fold.closed]).toEqual(['m1'])
  })

  it('leaves a mate the person folded by hand folded', () => {
    const byHand = flipFold(foldOf(), 'm1')
    const r = openForMessages(byHand, crewWith([msg('new', 'firstmate', 'm1')]), new Set())
    expect([...r.fold.closed]).toEqual(['m1'])
  })

  it('does not count a message twice', () => {
    const first = openForMessages(foldOf(['m1']), crewWith([msg('new', 'firstmate', 'm1')]), new Set())
    const again = openForMessages(flipFold(first.fold, 'm1'), crewWith([msg('new', 'firstmate', 'm1')]), first.seen)
    expect([...again.fold.closed]).toEqual(['m1'])
  })

  it('names the quiet mates: idle, with only idle or done workers', () => {
    const c = crewWith([])
    c.decks[1]!.workers[0]!.state = 'working'
    expect(quietDecks(c)).toEqual(['m1'])
  })
})
