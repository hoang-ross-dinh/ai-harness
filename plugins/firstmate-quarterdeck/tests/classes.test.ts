// The drawing components are classes that draw themselves, and a Flight walks the cells of its hop.
import { expect, test } from 'claude-code/testing'
import { Deck, LogRow, Pane, Station, quarterdeck } from '../hooks/draw.js'
import { Flight, flightPath, makeFlight } from '../hooks/anim.js'
import { Junction, Lane, LaneGraph } from '../hooks/lanes.js'
import { plan } from '../hooks/layout.js'
import { PRESETS } from '../hooks/theme.js'

const ui = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
}
const text = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(text).join(''))
const st = (id: string, state = 'idle') => ({ id, kind: 'ship', name: id, state, age: '1m', last: 'ok' })
const crew = {
  firstmate: st('firstmate', 'working'),
  decks: [{ lastAt: 0, mate: { ...st('alpha-mate', 'working'), kind: 'secondmate' }, workers: [st('w1'), st('w2', 'waiting')] }],
  messages: [],
}
const view = { crew, log: [{ at: 0, from: 'firstmate', to: 'alpha-mate', dir: 'down', text: 'go' }], now: 0, mode: 'cap' }

test('a Station draws one line with the mark in its state colour', () => {
  const t: any = new Station(st('alpha-mate', 'waiting'), { theme: PRESETS.default }).draw(ui, 'k')
  expect(text(t)).toBe('◆ alpha-mate  1m  ok')
  expect(t.props.children[1].props.color).toBe('yellow')
  expect(text(new Station(st('firstmate'), { firstmate: true }).draw(ui, 'fm'))).toMatch(/^⎈ firstmate/)
  expect(text(new Station(st('w'), {}).draw(ui, 'k', 50, ' '))).toBe(' ○ w  1m  ok') // a worker line keeps its indent
})

test('a Deck draws its mate line and one line per worker, or one collapsed line', () => {
  const p = plan(crew as never, { mode: 'cap', now: 0 })
  expect(new Deck(p.decks[0], 0).draw(ui, 50, p.gutter).map(text)).toEqual(['● alpha-mate  1m  ok', ' ○ w1  1m  ok', ' ◆ w2  1m  ok'])
  expect(new Deck({ collapsed: true, deck: { mate: st('alpha-mate') }, text: 'alpha-mate ▸ 2 workers · quiet' }, 0).draw(ui, 50, 5).map(text)).toEqual(['alpha-mate ▸ 2 workers · quiet'])
})

test('a LogRow draws time, names, direction mark and text, and a Pane draws everything and equals quarterdeck()', () => {
  expect(text(new LogRow(view.log[0], 0).draw(ui, 50))).toMatch(/firstmate ▼ alpha-mate {2}go$/)
  const pane = new Pane(view)
  expect(pane.plan.decks).toHaveLength(1)
  expect(pane.draw(ui)).toEqual(quarterdeck(ui, view))
  expect(pane.draw(ui)).toMatchObject({ type: 'Box' })
})

test('a Flight walks its hop one cell per step, follows a new layout, takes a new colour and is gone when its trail has left', () => {
  const p = plan(crew as never, { mode: 'cap', now: 0 })
  const m = { from: 'w2', to: 'alpha-mate', dir: 'up' }
  const f = makeFlight(flightPath(p, m)!, m)
  expect(f).toBeInstanceOf(Flight)
  const n = f.cells.length
  for (let i = 0; i < n + 2; i++) f.step()
  expect(f.pos).toBe(n + 2)
  expect(f.gone).toBe(false)
  f.step()
  expect(f.gone).toBe(true)
  expect(f.recolour(PRESETS['high-contrast']).color).toBe(PRESETS['high-contrast'].up.rgb)
  expect(f.follow(p)!.cells).toEqual(f.cells)
  expect(f.follow(plan({ ...crew, decks: [] } as never, { now: 0 }))).toBeNull() // no lanes: the hop is not drawn
})

test('the lane graph is made of Lane and Junction objects that draw themselves', () => {
  const g = new LaneGraph(plan(crew as never, { mode: 'cap', now: 0 }).decks)
  expect(g.lanes[0]).toBeInstanceOf(Lane)
  expect(g.junctions.every((j: unknown) => j instanceof Junction)).toBe(true)
  expect(g.rows()).toEqual(['│    ', '╰─┬─ ', '  ├─ ', '  └─ '])
})

test('the header legend is drawn in the colours of the flight dots, per preset', () => {
  const legend = (theme: any, cols?: number) => {
    const head: any = new Pane({ ...view, theme, cols }).draw(ui).children[0]
    return { line: text(head), parts: head.children.filter((c: any) => c.props?.color).map((c: any) => [text(c), c.props.color]) }
  }
  expect(legend(PRESETS.default)).toEqual({ line: '⎈ QUARTERDECK  ▼ instruction ▲ report', parts: [['▼ instruction', '#5f87ff'], ['▲ report', '#00d75f']] })
  for (const name of Object.keys(PRESETS)) {
    const t = (PRESETS as any)[name]
    expect(legend(t).parts).toEqual([['▼ instruction', t.down.text], ['▲ report', t.up.text]]) // every preset, in its own colours
  }
  expect(legend(PRESETS['colour-blind']).parts).toEqual([['▼ instruction', '#f0e442'], ['▲ report', '#009e73']])
  expect(legend(PRESETS.monochrome).parts).toEqual([['▼ instruction', '#ffffff'], ['▲ report', '#a0a0a0']]) // gray shades only
  expect(legend(undefined).parts[0][1]).toBe('#5f87ff') // no theme: the default
  expect(legend(PRESETS.default, 24).line.length).toBeLessThanOrEqual(24) // a narrow pane cuts the legend, not the title
})
