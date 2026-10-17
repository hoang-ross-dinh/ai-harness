// Dynamic width: the pane draws to the body width the host reports, with no upper limit, from 24 columns up.
import { expect, test } from 'claude-code/testing'
import { Deck, quarterdeck } from '../hooks/draw.js'
import { flightPath } from '../hooks/anim.js'
import { shortName } from '../hooks/feed.js'
import { MIN_COLS, MIN_TEXT, logString, plan, stationParts, width } from '../hooks/layout.js'
import { PRESETS } from '../hooks/theme.js'
import { SETTINGS_PANE, sampleView, settingsPane } from '../hooks/settings.js'
import { BLINK_NAMES } from '../hooks/blink.js'
import { REFRESH_NAMES } from '../hooks/refresh.js'
import { COMMAND, RENDER, START, world } from './support.ts'

const WIDTHS = [24, 50, 77, 140] // the minimum, the width asked at open, an odd width and a wide one
const table = {
  Box: (p: any) => ({ type: 'Box', props: p, children: p.children }),
  Text: (p: any) => ({ type: 'Text', props: p, children: p.children }),
  Raster: (p: any) => ({ type: 'Raster', props: p }),
  Button: (p: any) => ({ type: 'Button', props: p, children: [p.label] }),
}
const walk = (n: any, out: any[] = []): any[] => (typeof n === 'string' ? out : (out.push(n), (n.children ?? []).forEach((c: any) => walk(c, out)), out))
const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))
const texts = (tree: any) => walk(tree).filter((n) => n.type === 'Text').map(textOf)

const LONG = 'a long report text that goes on and on and on about the work in progress of the worker and then some more'
const crewOf = (mates: number) => ({
  firstmate: { id: 'firstmate', name: 'firstmate-with-a-very-long-name', state: 'working', age: 'now', last: LONG },
  decks: Array.from({ length: mates }, (_, i) => ({
    lastAt: 1,
    mate: { id: `m${i}`, kind: 'secondmate', name: `alpha-mate-with-a-very-long-name-${i}`, state: 'working', age: '1m', last: LONG },
    workers: [0, 1].map((j) => ({ id: `w${i}${j}`, kind: 'ship', name: `worker-${i}-${j}`, state: 'idle', age: '2m', last: LONG })),
  })),
  messages: [],
})
const log = Array.from({ length: 5 }, (_, i) => ({ at: i * 60000, from: 'firstmate', to: 'm0', fromRole: 'fm', toRole: 'sm', dir: 'down', text: LONG }))

test('a crew line takes the whole width: the last report grows, the name stays cut at 16 characters', () => {
  const name = 'abcdefghijklmnop' // 16 characters
  const tails = WIDTHS.map((cols) => stationParts({ state: 'working', name, age: '1m', last: LONG.repeat(2) }, false, cols).tail)
  expect(tails.map((t) => width(t))).toEqual(WIDTHS.map((cols) => cols - 2 - 16)) // each fills its line, cut with …
  expect(tails[3].endsWith('…') && tails[3].startsWith('  1m  a long report')).toBe(true)
  for (const cols of WIDTHS) {
    const p = stationParts({ state: 'working', name: shortName('a'.repeat(40)), age: '1m', last: LONG }, false, cols)
    expect(p.name).toBe('a'.repeat(15) + '…') // the name is cut at 16 whatever the width
    expect(width(p.mark + p.name + p.tail)).toBeLessThanOrEqual(cols)
  }
})

test('the log text grows with the width and every row fits', () => {
  const m = { at: 0, from: 'firstmate', to: 'alpha-mate', fromRole: 'fm', toRole: 'sm', dir: 'down', text: LONG }
  const w = WIDTHS.map((cols) => width(logString(m, cols)))
  expect(w).toEqual(WIDTHS) // the text fills each line, up to the width
  const short = width(logString({ ...m, text: 'ok' }, 140))
  expect(short).toBeLessThan(140) // a short text is not padded
})

for (const mates of [1, 3, 5]) {
  test(`${mates} mates: every line and the lane gutter are right at 24, 50, 77 and 140 columns`, () => {
    for (const cols of WIDTHS) {
      const view = { crew: crewOf(mates), log, now: 2, mode: 'cap', cols }
      const p = plan(view.crew as never, { mode: 'cap', now: 2, cols })
      expect(p.gutter).toBe(mates + 4) // the gutter does not depend on the width
      expect(p.lanes.every((r: string) => [...r].length === p.gutter)).toBe(true)
      const deckLines = p.decks.flatMap((d: any, i: number) => new Deck(d, i, undefined).draw(table, cols, p.gutter).map(textOf))
      for (const l of deckLines) expect(width(l)).toBeLessThanOrEqual(cols - p.gutter) // the text beside the lanes
      if (cols >= 77) expect(deckLines.some((l: string) => width(l) > 50 - p.gutter)).toBe(true) // the extra width is used
      for (const l of texts(quarterdeck(table, view))) expect(width(l)).toBeLessThanOrEqual(cols)
      const rule = texts(quarterdeck(table, view)).find((l) => l.startsWith('── messages'))!
      expect(width(rule)).toBe(cols)
    }
  })

  test(`${mates} mates: flights stay on the lane cells at every width`, () => {
    for (const cols of WIDTHS) {
      const p = plan(crewOf(mates) as never, { mode: 'cap', now: 2, cols })
      for (const m of [{ from: 'firstmate', to: 'm0', dir: 'down' }, { from: 'm0', to: 'firstmate', dir: 'up' }, { from: 'm0', to: 'w00', dir: 'down' }, { from: 'w01', to: 'm0', dir: 'up' }]) {
        const path = flightPath(p, m)!
        expect(path.cells.length).toBeGreaterThan(1)
        for (const [r, c] of path.cells) {
          expect(r >= 0 && r < p.lanes.length).toBe(true)
          expect(c >= 0 && c < p.gutter).toBe(true) // a cell of the gutter: it never depends on the pane width
        }
      }
    }
  })
}

test('a crew too long for the lanes draws no lanes at any width: the gutter leaves MIN_TEXT columns, or none', () => {
  expect(plan(crewOf(20) as never, { now: 2, cols: 24 }).gutter).toBe(0) // 24 columns: at most 8 mates have lanes
  expect(plan(crewOf(8) as never, { now: 2, cols: 24 }).gutter).toBe(12)
  expect(plan(crewOf(20) as never, { now: 2, cols: 140 }).gutter).toBe(24) // wide: the lanes stay for a longer crew
  expect(MIN_TEXT).toBe(12)
})

test('the sample and the settings pane fit every width, with no row wider than the pane', () => {
  for (const cols of WIDTHS) {
    for (const name of Object.keys(PRESETS)) {
      const tree = settingsPane(table as never, { saved: 'default', picked: name, blink: '5s', pickedBlink: '5s', refresh: '10s', pickedRefresh: '10s', cols, press: () => {} })
      for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(cols)
      for (const b of walk(tree).filter((n) => n.type === 'Button')) expect(width(b.props.label)).toBeLessThanOrEqual(cols)
      // a row of choices is no wider than the pane, and wraps in more rows when it does not fit
      for (const row of walk(tree).filter((n) => n.type === 'Box' && /^(blink|refresh):row/.test(n.props.key ?? ''))) expect(width(textOf(row))).toBeLessThanOrEqual(cols)
      const keys = walk(tree).filter((n) => n.type === 'Button').map((b) => b.props.key)
      expect(keys.filter((k: string) => k.startsWith('blink:'))).toEqual(BLINK_NAMES.map((n) => 'blink:' + n)) // every choice is still there
      expect(keys.filter((k: string) => k.startsWith('refresh:'))).toEqual(REFRESH_NAMES.map((n) => 'refresh:' + n))
    }
    const sample = sampleView(PRESETS.default, cols)
    for (const l of texts(quarterdeck(table, sample))) expect(width(l)).toBeLessThanOrEqual(cols)
  }
})

test('the pane through the mod draws to the body width it reports, 24 and up with no limit, and asks for 50 at open', async ($, on) => {
  const { clock, journal } = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  expect((journal.opens[0] as any).columns).toBe(50) // the width asked
  for (const bodyColumns of [10, 24, 50, 77, 140, 300]) {
    const tree = await $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns } } as never)
    const cols = Math.max(MIN_COLS, bodyColumns) // below 24 the pane draws 24
    for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(cols)
    expect(width(texts(tree).find((l) => l.startsWith('── messages'))!)).toBe(cols)
  }
  await $.command.run({ ...COMMAND, command: 'quarterdeck-settings' })
  for (const bodyColumns of [24, 50, 77, 140]) {
    const tree = await $.ui.render({ ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns } } as never)
    for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(bodyColumns)
    expect(width(texts(tree).find((l) => l.startsWith('── legend'))!)).toBe(bodyColumns)
  }
})
