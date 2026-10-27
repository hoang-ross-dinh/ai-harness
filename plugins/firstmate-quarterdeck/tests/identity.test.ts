// The identity colour of each second mate: the palettes, the name, the junction and the branch lines, nothing else.
import { expect, test } from 'claude-code/testing'
import type { Crew } from '../hooks/types.js'
import { Pane } from '../hooks/view/draw.js'
import { paintTriplets, makeFlight, flightPath, mixColours } from '../hooks/view/anim.js'
import { plan } from '../hooks/view/plan.js'
import { PRESETS, PRESET_NAMES, identityOf } from '../hooks/view/theme.js'
import { COMMAND, START, world } from './helpers/host.ts'
import { VIEWS, dE } from './helpers/colour.ts'
import { textOf as text, walk } from './helpers/tree.ts'
import { cellsOf } from './helpers/cells.ts'
import { st as stOf } from './helpers/stations.ts'
import { drawTable as ui } from './helpers/ui.ts'

const st = (id: string, state = 'working') => stOf(id, state as never)
const deck = (id: string, ws: string[]) => ({ lastAt: 0, mate: { ...st(id), kind: 'secondmate' }, workers: ws.map((w) => st(w)) })
const crewOf = (n: number) => ({ firstmate: st('firstmate'), decks: Array.from({ length: n }, (_, i) => deck(`m${i}-mate`, [`m${i}-w1`, `m${i}-w2`])), messages: [] }) as unknown as Crew

test('the default palette is magenta, orange, violet, pink and tan, then it repeats', () => {
  const ids = Array.from({ length: 7 }, (_, i) => identityOf(PRESETS.default!, i)!.text)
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
  for (const c of PRESETS['colour-blind']!.identity) {
    const [r, g, b] = [16, 8, 0].map((s) => (c.rgb >> s) & 255)
    expect(g! > 200 && r! < 60 && b! < 60).toBe(false)
    expect(r! > 200 && g! < 60 && b! < 60).toBe(false)
    expect(!(g! > r! + 60 && g! > b! + 60) || b! > 100).toBe(true) // never a green hue without blue in it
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
    for (const k of [2, 4]) expect([fg(d.mateRow + k, n + 1), fg(d.mateRow + k, n + 2)]).toEqual([ids[i], ids[i]]) // ├─ and └─ (a report row sits under the mate and each worker)
    expect(fg(d.mateRow + 1, n + 1)).toBe(ids[i]) // the junction goes on through the report row of the mate
    expect(fg(d.mateRow + 3, n + 1)).toBe(ids[i]) // the branch goes on through the report row of the first worker
    for (let c = 0; c <= n; c++) if (c < n - i) expect(fg(d.mateRow, c)).toBe(0x808080) // lanes of the mates below on its left
  })
  for (let r = 0; r < 3; r++) for (let c = 0; c < n; c++) expect(fg(r, c)).toBe(0x808080) // the 3 rows of the fan-out
  expect(fg(p.decks[0]!.mateRow!, 2)).toBe(0x808080) // the corner of the first lane
})

test('monochrome draws no identity colour', () => {
  const mono = walk(new Pane({ crew: crewOf(3), log: [], now: 0, mode: 'collapse', theme: PRESETS.monochrome }).draw(ui))
  expect(mono.filter((n) => n.type === 'Text' && n.props.bold && /-mate$/.test(text(n)))).toHaveLength(3)
  expect(mono.filter((n) => n.type === 'Text' && n.props.bold && /-mate$/.test(text(n))).every((n) => n.props.color === undefined)).toBe(true)
  const p = plan(crewOf(3) as never, { now: 0 })
  expect(p.graph!.colours(PRESETS.monochrome!).flat().every((c: number) => c === PRESETS.monochrome!.lane.rgb)).toBe(true) // every cell is the lane colour
})

test('a dot keeps its colour on an identity junction, its trail fades into the identity colour, and the cell is back after it', () => {
  const p = plan(crewOf(2) as never, { now: 0 })
  const m = { from: 'firstmate', to: 'm0-mate', dir: 'down' }
  const route = p.graph!.route(m as never)!.cells // the last cell is the stub right of the junction
  const colours = p.graph!.colours(PRESETS.default!)
  const [jr, jc] = route.at(-2)! // the junction
  expect(colours[jr]![jc]).toBe(0xd75fd7)
  const fg = (w: number[], r: number, c: number) => w[(r * p.gutter + c) * 3 + 1]
  const onJunction = Object.assign(makeFlight(flightPath(p, m as never)!, m as never, PRESETS.default), { pos: route.length - 2 })
  expect(fg(paintTriplets(p.lanes, 'lanes', [onJunction], 0x808080, colours), jr, jc)).toBe(0x87afff) // the head is blue
  const pastIt = Object.assign(makeFlight(flightPath(p, m as never)!, m as never, PRESETS.default), { pos: route.length - 1 }) // the head is one cell on: the junction is trail 1
  const w = paintTriplets(p.lanes, 'lanes', [pastIt], 0x808080, colours)
  expect(fg(w, jr, jc)).toBe(mixColours(0x87afff, 0xd75fd7, 3 / 4)) // a mix of the blue and the magenta, not the lane gray
  expect(fg(w, jr, jc)).not.toBe(0x808080)
  const [br, bc] = route.at(-3)! // the lane cell before it fades into the lane gray
  expect(fg(paintTriplets(p.lanes, 'lanes', [pastIt], 0x808080, colours), br, bc)).toBe(mixColours(0x87afff, 0x808080, 2 / 4))
  const after = paintTriplets(p.lanes, 'lanes', [], 0x808080, colours)
  expect(fg(after, jr, jc)).toBe(0xd75fd7) // after the flight the cell is the identity colour again
  const six = plan(crewOf(6) as never, { now: 0 })
  const sixColours = six.graph!.colours(PRESETS.default!)
  expect(six.decks.map((d: any) => sixColours[d.mateRow]![six.gutter - 3])).toEqual([0xd75fd7, 0xff8700, 0xaf87ff, 0xff5f87, 0xd7af87, 0xd75fd7]) // the 6th junction repeats the 1st
})

test('the colour-blind palette stays apart from its own roles and itself for normal vision, protanopia and deuteranopia', () => {
  const t: any = PRESETS['colour-blind']
  const roles = [t.working, t.idle, t.waiting, t.stopped, t.down, t.up, t.lane].map((c: any) => c.rgb)
  const ids = t.identity.map((c: any) => c.rgb)
  for (const view of VIEWS) {
    for (const id of ids) for (const r of roles) expect(dE(id, r, view)).toBeGreaterThanOrEqual(17)
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(dE(ids[i], ids[j], view)).toBeGreaterThanOrEqual(17)
  }
})

test('the high-contrast palette stays apart from its own roles and itself for normal vision', () => {
  const t: any = PRESETS['high-contrast']
  const roles = [t.working, t.idle, t.waiting, t.stopped, t.down, t.up, t.lane].map((c: any) => c.rgb)
  const ids = t.identity.map((c: any) => c.rgb)
  for (const id of ids) for (const r of roles) expect(dE(id, r)).toBeGreaterThanOrEqual(30)
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(dE(ids[i], ids[j])).toBeGreaterThanOrEqual(30)
})

test('a quiet deck keeps the identity colour of its name, bold, and the rest of its line stays dim', () => {
  const quiet = crewOf(2)
  quiet.decks[1] = { ...quiet.decks[1], lastAt: -99 * 60000, workers: quiet.decks[1]!.workers.map((w: any) => ({ ...w, state: 'idle' })), mate: { ...quiet.decks[1]!.mate, state: 'idle' } }
  const open = (theme: any, mode: 'collapse' | 'cap' = 'collapse') => walk(new Pane({ crew: quiet, log: [], now: 0, mode, theme }).draw(ui))
  const nameOf = (nodes: any[]) => nodes.find((n) => n.type === 'Text' && n.props.bold && text(n) === 'm1-mate')
  const collapsed = open(PRESETS.default)
  expect(collapsed.some((n) => n.type === 'Text' && /^m1-mate ▸ 2 workers/.test(text(n)))).toBe(true) // it is the one-line deck
  expect(nameOf(collapsed).props.color).toBe('#ff8700') // the colour of deck 1, as when it is open
  expect(nameOf(open(PRESETS.default, 'cap')).props.color).toBe('#ff8700')
  const rest = collapsed.find((n) => n.type === 'Text' && /^ ▸ 2 workers/.test(text(n)))
  expect(rest.props.dimColor).toBe(true)
  const mono = open(PRESETS.monochrome)
  expect(nameOf(mono)).toBeUndefined() // monochrome keeps the old whole dim line
  expect(mono.find((n) => n.type === 'Text' && /^m1-mate ▸/.test(text(n))).props.dimColor).toBe(true)
})

test('the demo draws the identity colours on its junctions through the mod', async ($, on) => {
  const { clock, journal } = world(on, { now: 0, cwd: '/work' })
  await $.session.start(START)
  await $.command.run({ ...COMMAND, command: 'quarterdeck-demo' })
  await clock.advance(1000)
  await clock.advance(83) // the first instruction has left, its dot is at the start of the lane
  const b = journal.blits.at(-1)!
  const words = cellsOf(b.cells)
  const fg = (r: number, c: number) => words[(r * b.columns! + c) * 3 + 1]
  expect([fg(3, 4), fg(3, 5)]).toEqual([0xd75fd7, 0xd75fd7]) // alpha-mate, 3 mates: the junction at column 4 and its stub, under the 3 rows of the fan-out
})
