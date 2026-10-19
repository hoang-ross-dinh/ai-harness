// Dynamic width: the pane draws to the body width the host reports, with no upper limit, from 24 columns up.
import { expect, test } from 'claude-code/testing'
import { Deck, quarterdeck } from '../hooks/view/draw.js'
import { flightPath, FRAME_MS } from '../hooks/view/anim.js'
import { shortName } from '../hooks/model/crew.js'
import { MIN_COLS, stationParts } from '../hooks/view/text.js'
import { MIN_TEXT, plan } from '../hooks/view/plan.js'
import { clean, width } from '../hooks/view/width.js'
import { logString } from './helpers/text.ts'
import { PRESETS } from '../hooks/view/theme.js'
import { SETTINGS_PANE, settingsPane } from '../hooks/view/settings-pane.js'
import { sampleLines } from '../hooks/view/sample.js'
import { BLINK_NAMES } from '../hooks/view/blink.js'
import { REFRESH_NAMES } from '../hooks/model/refresh.js'
import { COMMAND, MSG, RENDER, START, world } from './helpers/host.ts'
import { textOf, walk } from './helpers/tree.ts'
import { buttonTable as table } from './helpers/ui.ts'

const WIDTHS = [24, 50, 77, 140] // the minimum, the width asked at open, an odd width and a wide one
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
  expect(tails[3]!.endsWith('…') && tails[3]!.startsWith('  1m  a long report')).toBe(true)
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
      for (const l of texts(quarterdeck(table, view as never))) expect(width(l)).toBeLessThanOrEqual(cols)
      const rule = texts(quarterdeck(table, view as never)).find((l) => l.startsWith('── messages'))!
      expect(width(rule)).toBe(cols)
    }
  })

  test(`${mates} mates: flights stay on the lane cells at every width`, () => {
    for (const cols of WIDTHS) {
      const p = plan(crewOf(mates) as never, { mode: 'cap', now: 2, cols })
      for (const m of [{ from: 'firstmate', to: 'm0', dir: 'down' }, { from: 'm0', to: 'firstmate', dir: 'up' }, { from: 'm0', to: 'w00', dir: 'down' }, { from: 'w01', to: 'm0', dir: 'up' }]) {
        const path = flightPath(p, m as never)!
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
      const tree = settingsPane(table, { saved: 'default', picked: name, blink: '5s', pickedBlink: '5s', refresh: '10s', cols, press: () => {} })
      for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(cols)
      for (const b of walk(tree).filter((n) => n.type === 'Button')) expect(width(b.props.label)).toBeLessThanOrEqual(cols)
      // a row of choices is no wider than the pane, and wraps in more rows when it does not fit
      for (const row of walk(tree).filter((n) => n.type === 'Box' && /^(blink|speed|style|refresh):row/.test(n.props.key ?? ''))) expect(width(textOf(row))).toBeLessThanOrEqual(cols)
      const keys = walk(tree).filter((n) => n.type === 'Button').map((b) => b.props.key)
      expect(keys.filter((k: string) => k.startsWith('blink:'))).toEqual(BLINK_NAMES.map((n) => 'blink:' + n)) // every choice is still there
      expect(keys.filter((k: string) => k.startsWith('refresh:'))).toEqual(REFRESH_NAMES.map((n) => 'refresh:' + n))
    }
    for (const l of sampleLines(table, PRESETS.default!, cols).flatMap((n) => walk(n)).filter((n) => n.type === 'Text').map(textOf)) expect(width(l)).toBeLessThanOrEqual(cols)
  }
})

test('the pane through the mod draws to the body width it reports, 24 and up with no limit, and asks for 50 at open', async ($, on) => {
  const { clock, journal } = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  expect((journal.opens[0] as any).columns).toBe(50) // the width asked
  for (const bodyColumns of [10, 24, 50, 77, 140, 300]) {
    const tree = await $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns } })
    const cols = Math.max(MIN_COLS, bodyColumns) // below 24 the pane draws 24
    for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(cols)
    expect(width(texts(tree).find((l) => l.startsWith('── messages'))!)).toBe(cols)
  }
  await $.command.run({ ...COMMAND, command: 'quarterdeck-settings' })
  for (const bodyColumns of [24, 50, 77, 140]) {
    const tree = await $.ui.render({ ...RENDER, requestId: SETTINGS_PANE, props: { ...RENDER.props, bodyColumns } })
    for (const l of texts(tree)) expect(width(l)).toBeLessThanOrEqual(bodyColumns)
    expect(width(texts(tree).find((l) => l.startsWith('── sample'))!)).toBe(bodyColumns)
  }
})

// F1 of the round 4 review: the flight plan uses the width the pane draws with, so a flight is blitted only where lanes are drawn.
const manyMates = (n: number) => {
  const fs = new Map<string, string>([
    ['/fm/bin/fm-session-start.sh', '#!/usr/bin/env bash\n'],
    ['/fm/AGENTS.md', '# a firstmate home\n'],
  ])
  let list = ''
  for (let i = 0; i < n; i++) {
    const home = `/mates/m${i}`
    list += `- m${i}-mate - Owns m${i}. (home: ${home}; scope: m${i}; projects: none; added 2026-01-01)\n`
    fs.set(`${home}/bin/fm-session-start.sh`, '#!/usr/bin/env bash\n')
    fs.set(`${home}/AGENTS.md`, '# a second mate home\n')
    fs.set(`/fm/state/m${i}-mate.meta`, `window=sess:fm-m${i}\nkind=secondmate\n`)
    fs.set(`/fm/state/m${i}-mate.status`, 'working [at=1767344400]: hello\n')
  }
  fs.set('/fm/data/secondmates.md', list)
  return fs
}
const drawnLanes = (tree: any) => walk(tree).filter((n) => n.type === 'Raster').length
for (const [mates, cols, lanes] of [[9, 24, false], [9, 50, true], [40, 50, false], [40, 140, true]] as const) {
  test(`${mates} mates at ${cols} columns: a flight is blitted when and only when the lanes are drawn`, async ($, on) => {
    const { clock, fs, journal } = world(on, { now: 1767344400000, fs: manyMates(mates) })
    await $.session.start(START)
    await $.command.run(COMMAND)
    await clock.advance(0)
    const render = () => $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns: cols } })
    expect(drawnLanes(await render()) > 0).toBe(lanes)
    fs.set('/fm/state/m0-mate.inbox/001.msg', MSG('2026-01-02T09:00:00Z', 'go'))
    await clock.advance(2000)
    await render()
    const n = journal.blits.length
    await clock.advance(FRAME_MS * 2)
    expect(journal.blits.length > n).toBe(lanes) // a lane-less pane has no Raster to blit to and no arrival blink
  })
}

test('a width change in the air moves the flight onto the new lanes', async ($, on) => {
  const { clock, fs, journal } = world(on, { now: 1767344400000, fs: manyMates(9) })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  const render = (bodyColumns: number) => $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns } })
  await render(50)
  fs.set('/fm/state/m0-mate.inbox/001.msg', MSG('2026-01-02T09:00:00Z', 'go'))
  await clock.advance(2000)
  await render(50)
  await clock.advance(FRAME_MS)
  const n = journal.blits.length
  expect(n).toBeGreaterThan(0) // in the air at 50 columns
  await render(24) // the lanes are gone: the flight is dropped, not drawn on a missing Raster
  await clock.advance(FRAME_MS * 3)
  expect(journal.blits.length).toBe(n)
})

test('a body width that is not a finite number falls back to the open width', async ($, on) => {
  const { clock } = world(on, { now: 0 })
  await $.session.start(START)
  await $.command.run(COMMAND)
  await clock.advance(0)
  for (const bodyColumns of [NaN, Infinity, -Infinity, undefined, null, 'wide']) {
    const tree = await $.ui.render({ ...RENDER, props: { ...RENDER.props, bodyColumns: bodyColumns as number } })
    expect(width(texts(tree).find((l) => l.startsWith('── messages'))!)).toBe(50)
  }
})

// The ANSI escape sequences that clean() drops with their text, one form each, and the ones it leaves (its ESC becomes a blank).
test('clean drops the CSI forms: SGR, colon colour, private, no parameter, an intermediate byte and a tilde final byte', () => {
  const E = '\u001b'
  const dropped: [string, string][] = [
    [`a${E}[31mb`, 'ab'],
    [`a${E}[38:2::255:0:0mb`, 'ab'], // the colon form of a colour
    [`a${E}[>4;2mb`, 'ab'], // a private parameter byte
    [`a${E}[?25lb`, 'ab'],
    [`a${E}[mb`, 'ab'], // no parameter at all
    [`a${E}[2 qb`, 'ab'], // an intermediate byte before the final byte
    [`a${E}[5~b`, 'ab'], // a final byte that is no letter
  ]
  for (const [raw, shown] of dropped) expect(clean(raw)).toBe(shown)
})

test('clean drops the OSC forms, ended by BEL or by ST, and an OSC with no end takes at most 256 characters and stops at a newline', () => {
  const E = '\u001b'
  expect(clean(`a${E}]0;title\u0007b`)).toBe('ab') // the window title, BEL ended
  expect(clean(`a${E}]8;;http://x${E}\\link${E}]8;;${E}\\b`)).toBe('alinkb') // a hyperlink: the label stays
  expect(clean(`a${E}]0;title`)).toBe('a') // no end: the text is part of the sequence
  expect(clean(`a${E}]0;ti\nb`)).toBe('a b') // a newline stops it: the text after it stays
  expect(clean(`a${E}]${'x'.repeat(256)}tail`)).toBe('atail') // at most 256 characters of payload
  expect(clean(`a${E}]${'x'.repeat(256)}${'y'.repeat(4)}`)).toBe('ayyyy')
  expect(clean(`a${E}]${'x'.repeat(256)}\u0007b`)).toBe('ab') // 256 characters and then the BEL: the whole sequence goes
})

test('clean leaves a lone ESC and a sequence with no end as text, and the ESC becomes a blank', () => {
  const E = '\u001b'
  expect(clean(`a${E}b`)).toBe('a b') // the character after a lone ESC stays
  expect(clean(`a${E}[31`)).toBe('a [31') // an unterminated CSI
  expect(clean(`a${E}(Bb`)).toBe('a (Bb') // a charset sequence is not dropped
  expect(clean('a\u009b31mb')).toBe('a 31mb') // the C1 form of CSI: the control becomes a blank
  expect(clean(null)).toBe('')
  expect(clean(undefined)).toBe('')
})
