import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Crew, Message } from '../server/crew/types'
import { CrewTree } from '../web/src/CrewTree'
import { Flights } from '../web/src/Flights'
import { FlightLayer, planFlight } from '../web/src/flightplay'
import { Animator, BLINK_MS, DOT, FLIGHT_MAX_MS, FLIGHT_MIN_MS, MAX_FLIGHTS, TRAIL_OPACITY, TRAIL_STAGGER_MS, type Box, type Flight, type MotionConfig, blinkStyle, flightDuration, flightPath, hopDrawn, pathLength, pathOffsets, rowIds, viewOf } from '../web/src/motion'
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

// ---- a browser in a few lines: boxes that answer `getBoundingClientRect`, and a layer that plays animations by hand ----
class FakeAnim {
  onfinish: (() => void) | null = null
  cancelled = false
  constructor(
    public frames: { transform: string; offset: number }[],
    public opts: { duration: number; delay: number; easing: string; fill: string },
  ) {}
  cancel() {
    this.cancelled = true
  }
  finish() {
    this.onfinish?.()
  }
}
class FakeEl {
  style: Record<string, string> = {}
  textContent = ''
  anims: FakeAnim[] = []
  layer?: FakeLayer
  constructor(
    public dataset: Record<string, string> = {},
    private box: Box = { left: 0, top: 0, width: 0, height: 0 },
  ) {}
  getBoundingClientRect() {
    return this.box
  }
  animate(frames: FakeAnim['frames'], opts: FakeAnim['opts']) {
    const a = new FakeAnim(frames, opts)
    this.anims.push(a)
    return a
  }
  remove() {
    this.layer?.children.delete(this)
  }
}
class FakeLayer extends FakeEl {
  children = new Set<FakeEl>()
  ownerDocument = { createElement: () => new FakeEl() }
  appendChild(e: FakeEl) {
    e.layer = this
    this.children.add(e)
  }
}
class FakeHost extends FakeEl {
  constructor(public parts: FakeEl[]) {
    super({}, { left: 100, top: 50, width: 400, height: 300 })
  }
  querySelectorAll(sel: string) {
    const attr = /\[data-(\w+)\]/.exec(sel)![1]!
    return this.parts.filter((p) => attr in p.dataset)
  }
}
// A map of the firstmate, one second mate and one worker of it, each row 40 px under the one above, on a lane at x = 120.
const at = (y: number, x = 10): Box => ({ left: 100 + x, top: 50 + y, width: 10, height: 20 })
const W = { fm: 'firstmate', mate: 'a-mate', worker: 'a-w1' }
function world(skip: string[] = []) {
  const marks = [[W.fm, 0], [W.mate, 40], [W.worker, 80]].filter(([id]) => !skip.includes(id as string)).map(([id, y]) => new FakeEl({ mark: id as string }, at(y as number)))
  const lanes = [new FakeEl({ trunk: '' }, { left: 100 + 20, top: 50, width: 1, height: 300 }), new FakeEl({ branch: W.mate }, { left: 100 + 60, top: 50 + 40, width: 1, height: 200 })]
  const host = new FakeHost([...marks, ...lanes])
  const layer = new FakeLayer()
  return { host, layer }
}
// A page: the animator redraws the layer on every change, as the Flights component does after each draw.
async function page(rowsOf = [W.fm, W.mate, W.worker], opts: { skip?: string[]; config?: MotionConfig } = {}) {
  const crew = await fixtureCrew()
  const a = new Animator(opts.config ?? cfg)
  a.ingest(crew, rowsOf, NOW)
  const { host, layer } = world(opts.skip)
  const fl = new FlightLayer(host as never, layer as never, a)
  const p = PRESETS.default
  a.subscribe(() => fl.sync(p))
  const send = (...m: Message[]) => {
    a.ingest(withMessages(crew, ...m), rowsOf, NOW)
    fl.sync(p)
  }
  const glyphs = () => [...layer.children].sort((x, y) => x.anims[0]!.opts.delay - y.anims[0]!.opts.delay)
  const finish = (k: number) => glyphs().find((g) => g.anims[0]!.opts.delay === k * TRAIL_STAGGER_MS)!.anims[0]!.finish()
  return { crew, a, fl, host, layer, send, glyphs, finish }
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

  it('draws a hop when both of its ends are rows', () => {
    const rows = ['firstmate', 'a-mate', 'a-w1', 'b-mate']
    expect(hopDrawn(rows, msg('x', 'firstmate', 'b-mate', 'down'))).toBe(true)
    expect(hopDrawn(rows, msg('x', 'a-w1', 'a-mate', 'up'))).toBe(true)
  })

  it('draws no hop when an end is not a row', () => {
    expect(hopDrawn(['firstmate', 'a-mate'], msg('x', 'a-mate', 'hidden-worker', 'down'))).toBe(false)
  })
})

describe('the path and the duration of a flight', () => {
  const host: Box = { left: 100, top: 50, width: 400, height: 300 }
  const box = (x: number, y: number): Box => ({ left: 100 + x, top: 50 + y, width: 10, height: 20 })

  it('runs from the sender mark sideways to the lane, along it, then sideways to the receiver mark', () => {
    const lane: Box = { left: 100 + 30, top: 50, width: 1, height: 300 }
    const pts = flightPath(host, box(10, 0), box(40, 100), lane)
    // The marks are 10 by 20, so a centre is 5 and 10 px in. The lane is a 1 px border, so the path runs 1 px in from its left edge.
    expect(pts).toEqual([
      { x: 15, y: 10 },
      { x: 31, y: 10 },
      { x: 31, y: 110 },
      { x: 45, y: 110 },
    ])
    expect(pathLength(pts)).toBe(16 + 100 + 14)
    expect(pathOffsets(pts)).toEqual([0, 16 / 130, 116 / 130, 1])
  })

  it('takes length / 0.28 ms, no less than 450 ms and no more than 1200 ms', () => {
    expect(flightDuration(10)).toBe(FLIGHT_MIN_MS) // 36 ms by the rule, so the minimum
    expect(flightDuration(0)).toBe(450)
    expect(flightDuration(280)).toBeCloseTo(1000, 6) // a middle value, by the rule
    expect(flightDuration(130)).toBeCloseTo(464.29, 2)
    expect(flightDuration(336)).toBeCloseTo(FLIGHT_MAX_MS, 6) // the length where the rule reaches the maximum
    expect(flightDuration(5000)).toBe(FLIGHT_MAX_MS)
  })

  it('has offsets that never divide by zero, for a hop of no length', () => {
    const p = { x: 3, y: 4 }
    expect(pathOffsets([p, p, p, p]).every(Number.isFinite)).toBe(true)
  })

  it('plans the path, its offsets and its duration together', () => {
    const lane: Box = { left: 100 + 30, top: 50, width: 1, height: 300 }
    const plan = planFlight(host, box(10, 0), box(40, 100), lane)
    expect(plan.points).toHaveLength(4)
    expect(plan.offsets).toEqual(pathOffsets(plan.points))
    expect(plan.duration).toBe(flightDuration(130))
  })
})

describe('new messages', () => {
  it('make no flight on the first crew', async () => {
    const crew = await fixtureCrew()
    const a = new Animator(cfg)
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rowIds(crew, false), NOW)
    expect(a.flights).toHaveLength(0)
    expect(a.blinks.starts.size).toBe(0)
  })

  it('make a flight for a new message under 30 s old and none for an older one', async () => {
    const { crew, rows, a } = await primed()
    const mate = crew.decks[0]!.mate.id
    a.ingest(withMessages(crew, msg('new', 'firstmate', mate, 'down', 1000), msg('old', 'firstmate', mate, 'up', 31_000)), rows, NOW)
    expect(a.flights.map((f) => f.msg.id)).toEqual(['new'])
    expect(a.blinks.starts.size).toBe(0) // the old one does not blink either
  })

  it('make no second flight for a message that was seen', async () => {
    const { crew, rows, a } = await primed()
    const next = withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down'))
    a.ingest(next, rows, NOW)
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

  it('start a relay only when the flight into its sender has arrived', async () => {
    const { crew, rows, a } = await primed()
    const d = crew.decks.find((x) => x.workers.length)!
    const [m1, m2] = [msg('in', 'firstmate', d.mate.id, 'down', 2000), msg('out', d.mate.id, d.workers[0]!.id, 'down', 1000)]
    a.ingest(withMessages(crew, m2, m1), rows, NOW)
    const [first, second] = ['in', 'out'].map((id) => a.flights.find((f) => f.msg.id === id)!) as [Flight, Flight]
    expect(second.after).toBe(first)
    expect(a.ready()).toEqual([first])
    a.launch(first)
    expect(a.ready()).toEqual([]) // still waiting while the first one flies
    a.land(first, NOW + 600)
    expect(a.ready()).toEqual([second])
  })

  it('let a flight go on when the flight before it was dropped', async () => {
    const { crew, rows, a } = await primed()
    const d = crew.decks.find((x) => x.workers.length)!
    const [m1, m2] = [msg('in', 'firstmate', d.mate.id, 'down', 2000), msg('out', d.mate.id, d.workers[0]!.id, 'down', 1000)]
    a.ingest(withMessages(crew, m2, m1), rows, NOW)
    a.flights = a.flights.filter((f) => f.msg.id === 'out')
    expect(a.ready().map((f) => f.msg.id)).toEqual(['out'])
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

  it('make no flight for a hop that is not drawn, and the receiver still blinks', async () => {
    const { crew, rows, a } = await primed()
    const d = crew.decks.find((x) => x.workers.length)!
    const folded = rows.filter((r) => r !== d.workers[0]!.id) // the worker is not a row, as when its second mate is folded
    a.ingest(withMessages(crew, msg('up', d.workers[0]!.id, d.mate.id, 'up')), folded, NOW)
    expect(a.flights).toHaveLength(0)
    expect(a.look(d.mate.id, 'bold')).toEqual({ style: 'bold', dir: 'up' })
  })
})

describe('blink', () => {
  // A flight lands at once: the blink does not depend on how the flight was drawn.
  const arrive = async (config = cfg) => {
    const { crew, rows, a } = await primed(config)
    const mate = crew.decks[0]!.mate.id
    a.ingest(withMessages(crew, msg('new', 'firstmate', mate, 'down')), rows, NOW)
    a.land(a.flights[0]!, NOW)
    return { a, mate, t: NOW }
  }

  it('starts on the receiver when the flight arrives, in the direction of the message', async () => {
    const { a, mate } = await arrive()
    expect(a.look(mate, 'pulse')).toEqual({ style: 'pulse', dir: 'down' })
    expect(a.look('firstmate', 'pulse')).toBe(false)
  })

  it('does not start while the flight is still on its way', async () => {
    const { crew, rows, a } = await primed()
    const mate = crew.decks[0]!.mate.id
    a.ingest(withMessages(crew, msg('new', 'firstmate', mate, 'down')), rows, NOW)
    a.launch(a.flights[0]!)
    expect(a.look(mate, 'pulse')).toBe(false)
    expect(a.blinking).toBe(false)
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
  it('makes no flight, and the receiver stays on for the blink time instead of flashing', async () => {
    const { crew, rows, a } = await primed({ ...cfg, reduced: true })
    const mate = crew.decks[0]!.mate.id
    a.ingest(withMessages(crew, msg('new', 'firstmate', mate, 'down')), rows, NOW)
    expect(a.flights).toHaveLength(0)
    const on = (ms: number) => {
      a.now = NOW + ms
      return a.look(mate, 'bold') !== false
    }
    expect([on(0), on(500), on(1500), on(1999), on(2000)]).toEqual([true, true, true, true, false])
  })

  it('stops a flight that runs when the preference turns on', async () => {
    const { crew, rows, a } = await primed()
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rows, NOW)
    expect(a.flights).toHaveLength(1)
    a.configure({ ...cfg, reduced: true })
    expect(a.flights).toHaveLength(0)
  })

  it('draws no glyph on the layer', async () => {
    const t = await page([W.fm, W.mate, W.worker], { config: { ...cfg, reduced: true } })
    t.send(msg('new', W.fm, W.mate, 'down'))
    expect(t.layer.children.size).toBe(0)
  })
})

describe('timers', () => {
  it('run the blink timer only while a blink is left, and no timer for a flight', async () => {
    const { crew, rows, a } = await primed()
    a.ingest(withMessages(crew, msg('new', 'firstmate', crew.decks[0]!.mate.id, 'down')), rows, NOW)
    expect(a.active).toBe(true)
    expect(a.blinking).toBe(false) // a flight is moved by the browser
    a.land(a.flights[0]!, NOW)
    expect(a.blinking).toBe(true)
    a.frame(NOW + 5000)
    expect(a.active).toBe(false)
    expect(a.blinking).toBe(false)
  })
})

describe('the layer', () => {
  it('plays four glyphs on a pixel path, with the stagger, the opacities and the colour of the direction', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    const g = t.glyphs()
    expect(g.map((e) => e.textContent)).toEqual(DOT)
    expect(g.map((e) => e.style.opacity)).toEqual(TRAIL_OPACITY.map(String))
    expect(g.map((e) => e.anims[0]!.opts.delay)).toEqual([0, 70, 140, 210])
    expect(new Set(g.map((e) => e.style.color))).toEqual(new Set([PRESETS.default.hues.down]))
    for (const e of g) {
      const a = e.anims[0]!
      expect(a.opts.easing).toBe('ease-in-out')
      expect(a.opts.fill).toBe('both')
      // Sender mark centre (15, 10), lane x 21, receiver mark centre (15, 50): 6 + 40 + 6 px.
      expect(a.frames.map((f) => f.transform)).toEqual(['translate(15px, 10px) translate(-50%, -50%)', 'translate(21px, 10px) translate(-50%, -50%)', 'translate(21px, 50px) translate(-50%, -50%)', 'translate(15px, 50px) translate(-50%, -50%)'])
      expect(a.opts.duration).toBe(flightDuration(6 + 40 + 6))
      expect(a.frames.map((f) => f.offset)).toEqual([0, 6 / 52, 46 / 52, 1])
    }
    expect(g[0]!.anims[0]!.opts.duration).toBe(FLIGHT_MIN_MS) // 52 px is under the minimum
  })

  it('takes a report from a worker along the branch of its second mate, in the colour of the report', async () => {
    const t = await page()
    t.send(msg('up', W.worker, W.mate, 'up'))
    const frames = t.glyphs()[0]!.anims[0]!.frames
    expect(frames[1]!.transform).toContain('translate(61px, 90px)') // the branch of the mate, at the row of the worker
    expect(t.glyphs()[0]!.style.color).toBe(PRESETS.default.hues.up)
  })

  it('keeps no box, background, shadow or border on a flight element', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    for (const e of t.glyphs()) expect(Object.keys(e.style).filter((k) => /background|shadow|border|padding|outline/i.test(k))).toEqual([])
  })

  it('lands when the head arrives, starts the blink then, and leaves the layer empty when the trail is over', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    expect(t.a.blinking).toBe(false)
    t.finish(0)
    expect(t.a.look(W.mate, 'bold')).not.toBe(false)
    expect(t.layer.children.size).toBe(3) // the trail is still on its way
    for (const k of [1, 2, 3]) t.finish(k)
    expect(t.layer.children.size).toBe(0)
  })

  it('starts a relay when the flight before it arrives, and not before', async () => {
    const t = await page()
    t.send(msg('out', W.mate, W.worker, 'down', 500), msg('in', W.fm, W.mate, 'down', 1000))
    expect(t.layer.children.size).toBe(4) // the first flight only
    expect(t.glyphs()[0]!.anims[0]!.frames[0]!.transform).toContain('translate(15px, 10px)') // from the firstmate
    t.finish(0)
    expect(t.layer.children.size).toBe(3 + 4) // the trail of the first, and the four of the second
    const second = [...t.layer.children].filter((e) => e.anims[0]!.frames[0]!.transform.includes('translate(15px, 50px)'))
    expect(second).toHaveLength(4) // from the second mate
    expect(t.a.look(W.mate, 'bold')).not.toBe(false)
  })

  it('draws no flight for a row that is not on the page, and the receiver blinks', async () => {
    const t = await page([W.fm, W.mate, W.worker], { skip: [W.worker] })
    t.send(msg('out', W.mate, W.worker, 'down'))
    expect(t.layer.children.size).toBe(0)
    expect(t.a.flights).toHaveLength(0)
    expect(t.a.look(W.worker, 'bold')).not.toBe(false)
  })

  it('draws no flight for a row that the rows say is folded away, and the receiver blinks', async () => {
    const t = await page([W.fm, W.mate])
    t.send(msg('out', W.worker, W.mate, 'up'))
    expect(t.layer.children.size).toBe(0)
    expect(t.a.look(W.mate, 'bold')).not.toBe(false)
  })

  it('ends a running flight with no stray element when the rows change', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    const els = t.glyphs()
    t.a.ingest(withMessages(t.crew, msg('new', W.fm, W.mate, 'down')), [W.fm, W.mate], NOW + 100)
    t.fl.sync(PRESETS.default)
    expect(t.layer.children.size).toBe(0)
    expect(els.every((e) => e.anims[0]!.cancelled)).toBe(true)
    expect(t.a.flights).toHaveLength(0)
    expect(t.a.blinking).toBe(false) // it ended, it did not arrive
  })

  it('ends a running flight, and the trail of one that arrived, when the window resizes', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    t.finish(0) // arrived: its trail still runs
    t.send(msg('more', W.mate, W.worker, 'down', 500))
    expect(t.layer.children.size).toBeGreaterThan(3)
    t.a.relayout()
    expect(t.layer.children.size).toBe(0)
    expect(t.a.flights).toHaveLength(0)
  })

  it('cuts the glyphs of a flight that a burst pushed out', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    const before = t.glyphs()
    t.a.flights = []
    t.fl.sync(PRESETS.default)
    expect(t.layer.children.size).toBe(0)
    expect(before.every((e) => e.anims[0]!.cancelled)).toBe(true)
  })

  it('draws no flight where the browser has no animation API, and the receiver blinks', async () => {
    const t = await page()
    ;(t.layer as { animate?: unknown }).animate = undefined
    t.send(msg('new', W.fm, W.mate, 'down'))
    expect(t.layer.children.size).toBe(0)
    expect(t.a.look(W.mate, 'bold')).not.toBe(false)
  })

  it('removes everything when the page leaves', async () => {
    const t = await page()
    t.send(msg('new', W.fm, W.mate, 'down'))
    t.fl.dispose()
    expect(t.layer.children.size).toBe(0)
  })
})

describe('the map in motion', () => {
  it('draws no lane in the rows, and the blink on the receiver name when the flight arrives', async () => {
    const { crew, rows, a } = await primed()
    const mate = crew.decks[0]!.mate.id
    const next = withMessages(crew, msg('new', 'firstmate', mate, 'down'))
    a.ingest(next, rows, NOW)
    const p = PRESETS.default
    const flying = renderToStaticMarkup(<CrewTree crew={next} now={NOW} collapse={false} preset={p} motion={viewOf(a, 'bold')} closed={new Set()} onToggle={() => undefined} />)
    expect(flying).not.toContain('data-flights')
    expect(flying).not.toContain('data-lane=')
    expect(flying).not.toContain('data-blink')
    a.land(a.flights[0]!, NOW)
    const arrived = renderToStaticMarkup(<CrewTree crew={next} now={NOW} collapse={false} preset={p} motion={viewOf(a, 'bold')} closed={new Set()} onToggle={() => undefined} />)
    expect(arrived).toContain(`title="${mate}" data-blink="bold"`)
    expect(arrived).toContain('text-decoration:underline')
  })

  it('marks each row and each lane for the layer to measure', async () => {
    const crew = await fixtureCrew()
    const h = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
    expect(h.match(/data-mark=/g)).toHaveLength(rowIds(crew, false).length)
    expect(h.match(/data-trunk/g)).toHaveLength(1)
    for (const d of crew.decks) expect(h).toContain(`data-branch="${d.mate.id}"`)
    expect(h).not.toContain('data-blink')
  })

  it('has no mark and no branch for the workers of a folded second mate', async () => {
    const crew = await fixtureCrew()
    const d = crew.decks.find((x) => x.workers.length)!
    const h = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS.default} closed={new Set([d.mate.id])} onToggle={() => undefined} />)
    expect(h).not.toContain(`data-branch="${d.mate.id}"`)
    expect(h).not.toContain(`data-mark="${d.workers[0]!.id}"`)
  })

  it('puts the layer above the map, hidden from the screen reader and deaf to the pointer', async () => {
    const { a } = await primed()
    const h = renderToStaticMarkup(
      <Flights animator={a} preset={PRESETS.default}>
        <p>map</p>
      </Flights>,
    )
    expect(h).toContain('data-flights')
    expect(h).toContain('aria-hidden="true"')
    expect(h).toContain('pointer-events:none')
    expect(h).toContain('position:absolute')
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
