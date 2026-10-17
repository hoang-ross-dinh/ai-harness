// The identity colour of each second mate: the palettes, the name, the junction and the branch lines, nothing else.
import { expect, test } from 'claude-code/testing'
import { Pane } from '../hooks/draw.js'
import { paintTriplets, makeFlight, flightPath } from '../hooks/anim.js'
import { plan } from '../hooks/layout.js'
import { PRESETS, PRESET_NAMES, identityOf } from '../hooks/theme.js'
import { COMMAND, START, world } from './support.ts'

const ui = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
}
const walk = (n: any, out: any[] = []): any[] => {
  if (typeof n === 'string') return out
  out.push(n)
  ;(n.children ?? []).forEach((c: any) => walk(c, out))
  return out
}
const text = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(text).join(''))
const cellsOf = (b64: string) => new Uint32Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)
const st = (id: string, state = 'working') => ({ id, kind: 'ship', name: id, state, age: '1m', last: 'ok' })
const deck = (id: string, ws: string[]) => ({ lastAt: 0, mate: { ...st(id), kind: 'secondmate' }, workers: ws.map((w) => st(w)) })
const crewOf = (n: number) => ({ firstmate: st('firstmate'), decks: Array.from({ length: n }, (_, i) => deck(`m${i}-mate`, [`m${i}-w1`, `m${i}-w2`])), messages: [] })

test('the default palette is magenta, orange, violet, pink and tan, then it repeats', () => {
  const ids = Array.from({ length: 7 }, (_, i) => identityOf(PRESETS.default, i)!.text)
  expect(ids).toEqual(['#d75fd7', '#ff8700', '#af87ff', '#ff5f87', '#d7af87', '#d75fd7', '#ff8700'])
})

test('each preset has its own palette: 5 distinct colours, none of a state or direction role, and monochrome has none', () => {
  for (const name of PRESET_NAMES) {
    const t: any = (PRESETS as any)[name]
    if (name === 'monochrome') {
      expect(t.identity).toEqual([])
      expect(identityOf(t, 0)).toBeNull()
      continue
    }
    expect(new Set(t.identity.map((c: any) => c.rgb)).size).toBe(5)
    const roles = [t.working, t.idle, t.waiting, t.stopped, t.down, t.up, t.lane].map((c: any) => c.rgb)
    for (const c of t.identity) expect(roles).not.toContain(c.rgb)
  }
  const palettes = PRESET_NAMES.map((n) => ((PRESETS as any)[n].identity as any[]).map((c) => c.rgb).join())
  expect(new Set(palettes).size).toBe(4)
})

test('the colour-blind palette has no pure red or green and no red-green pair of hues', () => {
  for (const c of PRESETS['colour-blind'].identity) {
    const [r, g, b] = [16, 8, 0].map((s) => (c.rgb >> s) & 255)
    expect(g > 200 && r < 60 && b < 60).toBe(false)
    expect(r > 200 && g < 60 && b < 60).toBe(false)
    expect(!(g > r + 60 && g > b + 60) || b > 100).toBe(true) // never a green hue without blue in it
  }
})

test('the mate name takes the identity colour of its deck in order, and nothing else in the text does', () => {
  const nodes = walk(new Pane({ crew: crewOf(6), log: [], now: 0, mode: 'collapse', theme: PRESETS.default }).draw(ui))
  const names = nodes.filter((n) => n.type === 'Text' && n.props.bold && /-mate$/.test(text(n)))
  expect(names.map((n) => [text(n), n.props.color])).toEqual(
    ['#d75fd7', '#ff8700', '#af87ff', '#ff5f87', '#d7af87', '#d75fd7'].map((c, i) => [`m${i}-mate`, c]),
  )
  const workers = nodes.filter((n) => n.type === 'Text' && n.props.bold && /-w\d$/.test(text(n)))
  expect(workers).toHaveLength(12)
  expect(workers.every((n) => n.props.color === undefined)).toBe(true) // a worker name keeps the plain colour
  const marks = nodes.filter((n) => n.type === 'Text' && /^[●○◆✖]/.test(text(n)) && n.props.color)
  expect(marks.every((n) => n.props.color === 'green')).toBe(true) // the state marks keep their state colour
})

test('the junction and the branch lines of a deck take its identity colour, the lane and the fan-out stay gray', () => {
  const p = plan(crewOf(3) as never, { now: 0 })
  const pane = new Pane({ crew: crewOf(3), log: [], now: 0, mode: 'collapse', theme: PRESETS.default })
  const lanes = walk(pane.draw(ui)).find((n) => n.type === 'Raster')!
  const words = cellsOf(lanes.props.cells)
  const fg = (r: number, c: number) => words[(r * lanes.props.columns + c) * 3 + 1]
  const n = 3
  const ids = [0xd75fd7, 0xff8700, 0xaf87ff]
  p.decks.forEach((d: any, i: number) => {
    expect([fg(d.mateRow, n + 1), fg(d.mateRow, n + 2)]).toEqual([ids[i], ids[i]]) // the junction and its stub
    for (const k of [1, 2]) expect([fg(d.mateRow + k, n + 1), fg(d.mateRow + k, n + 2)]).toEqual([ids[i], ids[i]]) // ├─ and └─
    for (let c = 0; c <= n; c++) if (c < n - i) expect(fg(d.mateRow, c)).toBe(0x808080) // lanes of the mates below on its left
  })
  for (let c = 0; c < n; c++) expect(fg(0, c)).toBe(0x808080) // the fan-out
  expect(fg(p.decks[0].mateRow, 2)).toBe(0x808080) // the corner of the first lane
})

test('monochrome draws no identity colour, a flight keeps its colour over an identity cell and its trail fades into it', () => {
  const mono = walk(new Pane({ crew: crewOf(3), log: [], now: 0, mode: 'collapse', theme: PRESETS.monochrome }).draw(ui))
  expect(mono.filter((n) => n.type === 'Text' && n.props.bold && /-mate$/.test(text(n))).every((n) => n.props.color === undefined)).toBe(true)
  const p = plan(crewOf(2) as never, { now: 0 })
  const m = { from: 'firstmate', to: 'm0-mate', dir: 'down' }
  const f = Object.assign(makeFlight(flightPath(p, m)!, m, PRESETS.default), { pos: p.graph.route(m).cells.length - 1 }) // the head on the junction
  const colours = p.graph.colours(PRESETS.default)
  const w = paintTriplets(p.lanes, 'lanes', [f], 0x808080, colours)
  const [r, c] = f.cells[f.pos]
  const at = (rr: number, cc: number) => w[(rr * p.gutter + cc) * 3 + 1]
  expect(at(r, c)).toBe(0x5f87ff) // the dot is blue on the junction
  const [r1, c1] = f.cells[f.pos - 1]
  expect(at(r1, c1)).not.toBe(0x5f87ff) // the trail fades towards the lane
  const plain = paintTriplets(p.lanes, 'lanes', [], 0x808080, colours)
  expect(plain[(r * p.gutter + c) * 3 + 1]).toBe(0xff8700 === 0 ? 0 : colours[r][c]) // after the flight the cell is the identity colour again
})

test('the demo draws the identity colours on its junctions through the mod', async ($, on) => {
  const { clock, journal } = world(on, { now: 0, env: { FM_QUARTERDECK_HOME: '' } })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(1000)
  await clock.advance(250)
  const b = journal.blits.at(-1)!
  const words = cellsOf(b.cells)
  const fg = (r: number, c: number) => words[(r * b.columns! + c) * 3 + 1]
  expect([fg(1, 4), fg(1, 5)]).toEqual([0xd75fd7, 0xd75fd7]) // alpha-mate, 3 mates: the junction at column 4 and its stub
})
