import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CrewTree, WorkerStatsLine } from '../web/src/CrewTree'
import { COLLAPSED_BY_DEFAULT, demoCrew } from '../web/src/demo'
import { PRESETS } from '../web/src/theme'
import { rowIds } from '../web/src/motion'
import { flipId, statsText, workerStats } from '../web/src/view'

const w = (...states: string[]) => states.map((state) => ({ state })) as { state: 'working' }[]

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
    const h = renderToStaticMarkup(<WorkerStatsLine workers={w('working', 'working', 'stopped') as never} preset={PRESETS.default} />)
    expect(h).toContain('3 workers:')
    expect(h).toContain(`color:${PRESETS.default.hues.working}`)
    expect(h).toMatch(/data-stat="stopped"[^>]*>.*?✖.*?1 stopped/s)
    expect(h).not.toContain('data-stat="waiting"')
  })
})

describe('collapse of a second mate', () => {
  const now = Date.UTC(2026, 0, 1, 12, 1, 4)
  const crew = demoCrew(Date.UTC(2026, 0, 1, 12, 0, 0), now)
  const tree = (collapse: boolean, closed: readonly string[] = COLLAPSED_BY_DEFAULT) => renderToStaticMarkup(<CrewTree crew={crew} now={now} collapse={collapse} preset={PRESETS.default} closed={new Set(closed)} onToggle={() => undefined} />)
  const deck = (h: string, id: string) => h.split(`data-deck="${id}"`)[1]!.split('data-deck=')[0]!

  it('opens with one demo mate collapsed and the others expanded', () => {
    const h = tree(true)
    expect(COLLAPSED_BY_DEFAULT).toEqual(['mate-data'])
    expect(deck(h, 'mate-data')).toContain('aria-expanded="false"')
    expect(deck(h, 'mate-web')).toContain('aria-expanded="true"')
    expect(deck(h, 'mate-docs')).toContain('aria-expanded="true"')
  })

  it('replaces the workers of a collapsed mate with its stats line', () => {
    const d = deck(tree(true), 'mate-data')
    expect(d).toContain('5 workers:')
    expect(d).toContain('3 working')
    expect(d).toContain('1 done')
    expect(d).toContain('1 idle')
    expect(d).not.toContain('data-station="worker-1"')
    expect(d).not.toContain('idle/done')
    expect(d).toContain('aria-label="Show the workers of mate-data"')
  })

  it('counts every worker, whatever the Collapse idle/done switch hides', () => {
    expect(deck(tree(false), 'mate-data')).toContain('5 workers:')
    expect(deck(tree(true), 'mate-data')).toContain('5 workers:')
  })

  it('shows no stats line on an expanded mate', () => {
    expect(deck(tree(true), 'mate-web')).not.toContain('data-stats')
    expect(deck(tree(true), 'mate-web')).toContain('data-station="worker-6"')
    expect(tree(true, [])).not.toContain('data-stats')
  })

  // The state is a `useState` of CrewTree, so a new switch value or a new crew re-renders it and never resets it. The static
  // markup here checks what each side of the switch draws for the same state; the browser check covers the click itself.
  it('lets the switch decide the idle/done line of an open mate, and leaves a collapsed mate collapsed', () => {
    expect(deck(tree(true), 'mate-docs')).toContain('+1 idle/done')
    expect(deck(tree(false), 'mate-docs')).not.toContain('idle/done')
    expect(deck(tree(false), 'mate-docs')).toContain('data-station="worker-11"')
    expect(deck(tree(false), 'mate-data')).toContain('data-stats')
  })

  it('makes the toggle a native button, so Enter and Space press it', () => {
    expect(tree(true)).toMatch(/<button type="button" aria-expanded="false" aria-label="Show the workers of mate-data"/)
  })

  it('flips one id and never changes the set it is given', () => {
    const ids = new Set(['a'])
    expect([...flipId(ids, 'b')].sort()).toEqual(['a', 'b'])
    expect([...flipId(ids, 'a')]).toEqual([])
    expect([...ids]).toEqual(['a'])
  })

  it('gives the workers of a collapsed mate no row, so a flight walks only the rows that are drawn', () => {
    const open = rowIds(crew, true)
    const shut = rowIds(crew, true, new Set(COLLAPSED_BY_DEFAULT))
    expect(open).toContain('worker-1')
    expect(shut).not.toContain('worker-1')
    expect(shut).toContain('mate-data')
    expect(shut.length).toBeLessThan(open.length)
    for (const id of shut) expect(tree(true)).toContain(`data-station="${id}"`) // the rows of the motion are the rows of the map
  })
})
