import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Crew, Message } from '../server/crew/types'
import { CrewTree } from '../web/src/CrewTree'
import { Animator, BLINK_MS, type MotionConfig, Flight, FRAME_MS, MAX_FLIGHTS, TRAIL, blinkStyle, hopCells, laneCell, mixHex, rowIds, viewOf } from '../web/src/motion'
import { PRESETS, SURFACE_COLOURS } from '../web/src/theme'
import { reducedMotionStore } from '../web/src/useMotion'
import { expected, fixtureCrew } from './helpers'

const NOW = expected.now
const cfg: MotionConfig = { blink: '2s', speed: '500', reduced: false }
const msg = (id: string, from: string, to: string, dir: 'down' | 'up', ageMs = 1000): Message => ({
  id,
  at: NOW - ageMs,
  from,
  to,
  fromRole: from === 'firstmate' ? 'fm' : 'sm',
  toRole: 'sm',
  dir,
  text: 't',
})
const withMessages = (c: Crew, ...m: Message[]): Crew => ({ ...c, messages: [...m, ...c.messages] })
// An animator that has seen the fixture crew once, so the next crew can make flights.
async function primed(config: MotionConfig = cfg) {
  const crew = await fixtureCrew()
  const rows = rowIds(crew, false)
  const a = new Animator(config)
  a.ingest(crew, rows, NOW)
  return { crew, rows, a }
}
const run = (a: Animator, frames: number, t0 = NOW) => {
  for (let i = 1; i <= frames; i++) a.frame(t0 + i * FRAME_MS)
}

describe('rows and hops', () => {
  it('lists the firstmate, then each deck with its workers, as the map draws them', async () => {
    const crew = await fixtureCrew()
    const all = rowIds(crew, false)
    expect(all[0]).toBe('firstmate')
    expect(all).toHaveLength(1 + crew.decks.length + crew.decks.reduce((n, d) => n + d.workers.length, 0))
    const collapsed = rowIds(crew, true)
    expect(collapsed.length).toBeLessThan(all.length)
  })

  it('walks the rows between the two ends, down and up', () => {
    const rows = ['firstmate', 'a-mate', 'a-w1', 'b-mate']
    expect(hopCells(rows, msg('x', 'firstmate', 'b-mate', 'down'))).toEqual([0, 1, 2, 3])
    expect(hopCells(rows, msg('x', 'a-w1', 'a-mate', 'up'))).toEqual([2, 1])
  })

  it('draws no hop when an end is not a row', () => {
    expect(hopCells(['firstmate', 'a-mate'], msg('x', 'a-mate', 'hidden-worker', 'down'))).toBeNull()
  })
})

describe('flight', () => {
  it('moves one row per frame, arrives once and is gone after its trail', () => {
    const f = new Flight([0, 1, 2], msg('x', 'firstmate', 'a', 'down'))
    const arrivals = Array.from({ length: 2 + TRAIL + 2 }, () => f.step())
    expect(arrivals.filter(Boolean)).toHaveLength(1)
    expect(arrivals.indexOf(true)).toBe(1) // pos 2 is the last cell
    expect(f.gone).toBe(true)
  })

  it('paints the head and the fading trail on the lane, in the colour of its direction', () => {
    const p = PRESETS.default
    const f = new Flight([0, 1, 2, 3, 4], msg('x', 'firstmate', 'a', 'down'))
    f.pos = 3
    expect(laneCell([f], 3, p)).toEqual({ glyph: '●', colour: p.hues.down })
    expect(laneCell([f], 2, p).glyph).toBe('•')
    expect(laneCell([f], 1, p).glyph).toBe('∙')
    expect(laneCell([f], 0, p).glyph).toBe('·')
    expect(laneCell([f], 4, p)).toEqual({ glyph: '│', colour: p.hues.lane })
    expect(laneCell([f], 2, p).colour).toBe(mixHex(p.hues.down, p.hues.lane, 0.25 * 3))
  })

  it('keeps a waiting flight invisible', () => {
    const f = new Flight([0, 1], msg('x', 'firstmate', 'a', 'down'))
    f.pos = -2
    for (const r of [0, 1]) expect(laneCell([f], r, PRESETS.default).glyph).toBe('│')
  })
})

describe('new messages', () => {
  it('make no flight on the first crew', async () => {
    const crew = await fixtureCrew()
    const a = new Animator(cfg)
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rowIds(crew, false), NOW)
    expect(a.flights).toHaveLength(0)
  })

  it('make a flight for a new message under 30 s old and none for an older one', async () => {
    const { crew, rows, a } = await primed()
    const mate = crew.decks[0]!.mate.id
    a.ingest(withMessages(crew, msg('new', 'firstmate', mate, 'down', 1000), msg('old', 'firstmate', mate, 'up', 31_000)), rows, NOW)
    expect(a.flights.map((f) => f.msg.id)).toEqual(['new'])
  })

  it('make no second flight for a message that was seen', async () => {
    const { crew, rows, a } = await primed()
    const next = withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down'))
    a.ingest(next, rows, NOW)
    run(a, 1)
    a.ingest(next, rows, NOW + 500)
    expect(a.flights).toHaveLength(1)
  })

  it('make one flight for each hop and direction, and at most six', async () => {
    const { crew, rows, a } = await primed()
    const ids = rows.slice(1)
    const many = ids.flatMap((id, i) => [msg(`d${i}`, 'firstmate', id, 'down', 100 + i), msg(`u${i}`, id, 'firstmate', 'up', 100 + i)])
    a.ingest(withMessages(crew, ...many), rows, NOW)
    expect(a.flights.length).toBeLessThanOrEqual(MAX_FLIGHTS)
    const keys = a.flights.map((f) => [f.msg.from, f.msg.to].sort().join() + f.dir)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('start a relay on the frame after the flight into its sender arrives', async () => {
    const { crew, rows, a } = await primed()
    const d = crew.decks.find((x) => x.workers.length)!
    const [m1, m2] = [msg('in', 'firstmate', d.mate.id, 'down', 2000), msg('out', d.mate.id, d.workers[0]!.id, 'down', 1000)]
    a.ingest(withMessages(crew, m2, m1), rows, NOW)
    const [first, second] = ['in', 'out'].map((id) => a.flights.find((f) => f.msg.id === id)!)
    expect(first!.pos).toBe(0)
    expect(second!.pos).toBeLessThan(0)
    run(a, first!.cells.length)
    expect(second!.pos).toBeGreaterThanOrEqual(0)
  })

  it('drop a flight whose hop is no longer drawn after a layout change', async () => {
    const { crew, rows, a } = await primed()
    const d = crew.decks.find((x) => x.workers.length)!
    const next = withMessages(crew, msg('w', d.mate.id, d.workers[0]!.id, 'down'))
    a.ingest(next, rows, NOW)
    expect(a.flights).toHaveLength(1)
    a.ingest(next, rows.filter((r) => r !== d.workers[0]!.id), NOW + 100)
    expect(a.flights).toHaveLength(0)
  })
})

describe('blink', () => {
  const arrive = async (config = cfg) => {
    const { crew, rows, a } = await primed(config)
    const mate = crew.decks[0]!.mate.id
    a.ingest(withMessages(crew, msg('new', 'firstmate', mate, 'down')), rows, NOW)
    const hops = a.flights[0]!.cells.length
    run(a, hops - 1) // the dot is on the receiver now
    return { a, mate, t: NOW + (hops - 1) * FRAME_MS }
  }

  it('starts on the receiver when the flight arrives, in the direction of the message', async () => {
    const { a, mate } = await arrive()
    expect(a.look(mate, 'pulse')).toEqual({ style: 'pulse', dir: 'down' })
    expect(a.look('firstmate', 'pulse')).toBe(false)
  })

  it('switches between on and off every step and ends after the blink time', async () => {
    const { a, mate, t } = await arrive()
    const at = (ms: number) => {
      a.now = t + ms
      return a.look(mate, 'bold') !== false
    }
    expect([at(0), at(499), at(500), at(999), at(1000), at(1499), at(1500), at(1999), at(2000), at(5000)]).toEqual([true, true, false, false, true, true, false, false, false, false])
  })

  it('follows the speed setting', async () => {
    const { a, mate, t } = await arrive({ ...cfg, speed: '250' })
    const on = (ms: number) => {
      a.now = t + ms
      return a.look(mate, 'dim') !== false
    }
    expect([on(0), on(250), on(500)]).toEqual([true, false, true])
  })

  it('follows the blink time setting, and off turns it off', async () => {
    expect(BLINK_MS).toEqual({ off: 0, '1s': 1000, '2s': 2000, '3s': 3000, '5s': 5000 })
    const one = await arrive({ ...cfg, blink: '1s' })
    one.a.now = one.t + 1000
    expect(one.a.look(one.mate, 'bold')).toBe(false)
    one.a.now = one.t + 0
    const five = await arrive({ ...cfg, blink: '5s' })
    five.a.now = five.t + 4000
    expect(five.a.look(five.mate, 'bold')).not.toBe(false)
    const off = await arrive({ ...cfg, blink: 'off' })
    expect(off.a.look(off.mate, 'bold')).toBe(false)
    expect(off.a.blinks.starts.size).toBe(0)
  })

  it('a new blink time ends the blinks that run', async () => {
    const { a, mate } = await arrive()
    a.configure({ ...cfg, blink: '3s' })
    expect(a.look(mate, 'bold')).toBe(false)
  })

  it('gives each style its own look, and a colour pulse takes the arrow colour', () => {
    const p = PRESETS.default
    const n = { colour: '#112233', surface: SURFACE_COLOURS }
    expect(blinkStyle(false, p, n)).toEqual({})
    expect(blinkStyle({ style: 'pulse', dir: 'down' }, p, n)).toEqual({ color: p.hues.down })
    expect(blinkStyle({ style: 'pulse', dir: 'up' }, p, n)).toEqual({ color: p.hues.up })
    expect(blinkStyle({ style: 'bold', dir: 'down' }, p, n)).toEqual({ fontWeight: 700, textDecoration: 'underline' })
    expect(blinkStyle({ style: 'dim', dir: 'down' }, p, n)).toEqual({ opacity: 0.45 })
    expect(blinkStyle({ style: 'reverse', dir: 'down' }, p, n)).toEqual({ background: '#112233', color: SURFACE_COLOURS.background })
  })

  it('draws a colour pulse as bold and underline in monochrome', () => {
    const n = { surface: SURFACE_COLOURS }
    expect(blinkStyle({ style: 'pulse', dir: 'down' }, PRESETS.monochrome, n)).toEqual({ fontWeight: 700, textDecoration: 'underline' })
  })
})

describe('reduced motion', () => {
  it('makes no flight and no blink', async () => {
    const { crew, rows, a } = await primed({ ...cfg, reduced: true })
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rows, NOW)
    expect(a.flights).toHaveLength(0)
    run(a, 10)
    expect(a.blinks.starts.size).toBe(0)
    expect(a.active).toBe(false)
  })

  it('stops a flight and a blink that run when the preference turns on', async () => {
    const { crew, rows, a } = await primed()
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rows, NOW)
    expect(a.active).toBe(true)
    a.configure({ ...cfg, reduced: true })
    expect(a.active).toBe(false)
  })
})

describe('frames', () => {
  it('stay active while a flight or a blink is left, then go quiet', async () => {
    const { crew, rows, a } = await primed()
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rows, NOW)
    expect(a.active).toBe(true)
    run(a, 200)
    expect(a.active).toBe(false)
  })
})

describe('the map in motion', () => {
  it('shows the dot on its lane row and the blink on the receiver name', async () => {
    const { crew, rows, a } = await primed()
    const mate = crew.decks[0]!.mate.id
    const next = withMessages(crew, msg('new', 'firstmate', mate, 'down'))
    a.ingest(next, rows, NOW)
    const p = PRESETS.default
    const flying = renderToStaticMarkup(<CrewTree crew={next} now={NOW} collapse={false} preset={p} motion={viewOf(a, p, 'bold')} closed={new Set()} onToggle={() => undefined} />)
    expect(flying).toContain('●')
    expect(flying).not.toContain('data-blink')
    run(a, a.flights[0]!.cells.length - 1)
    const arrived = renderToStaticMarkup(<CrewTree crew={next} now={NOW} collapse={false} preset={p} motion={viewOf(a, p, 'bold')} closed={new Set()} onToggle={() => undefined} />)
    expect(arrived).toContain(`title="${mate}" data-blink="bold"`)
    expect(arrived).toContain('text-decoration:underline')
  })

  it('draws the plain lane when it is at rest', async () => {
    const crew = await fixtureCrew()
    const h = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
    expect(h.match(/data-lane=/g)).toHaveLength(rowIds(crew, false).length)
    expect(h).not.toContain('data-blink')
  })
})

describe('reduced-motion preference', () => {
  it('reads the media query and follows a change', () => {
    let matches = false
    const listeners = new Set<() => void>()
    const asked: string[] = []
    const store = reducedMotionStore((q) => {
      asked.push(q)
      return { get matches() { return matches }, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) } as never
    })
    expect(store.get()).toBe(false)
    const off = store.subscribe(() => undefined)
    expect(listeners.size).toBe(1)
    matches = true
    expect(store.get()).toBe(true)
    expect(asked.every((q) => q === '(prefers-reduced-motion: reduce)')).toBe(true)
    off()
    expect(listeners.size).toBe(0)
  })

  it('is false where there is no matchMedia', () => {
    expect(reducedMotionStore(undefined).get()).toBe(false)
  })
})
