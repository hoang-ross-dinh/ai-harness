// quarterdeck colour picker: a pure drawing from the saved preset and the highlighted one to an element tree.
// It takes the element table `ui` and never `$`. The sample is the real quarterdeck drawing of an invented crew,
// painted in the highlighted preset, so it shows every mark, the lanes and both flight colours.
import { quarterdeck } from './draw.js'
import { DOT_MARKS, flightPath, makeFlight, paintTriplets, toBase64, trailColours } from './anim.js'
import { COLUMNS, DIR, FIRSTMATE_MARK, STATE, fitSegments, plan } from './layout.js'
import { PRESETS, PRESET_NAMES, identityOf, themeOf } from './theme.js'

export const CONFIGURE_PANE = 'quarterdeck-configure'
export const PRESET_KEY = 'preset:'
export const PICKER_ROWS = 37 // title, hint, 4 presets, divider, the sample (11 lines), then the legend (13 lines)

const st = (id, state, last = '') => ({ id, name: id, kind: 'ship', state, age: '1m', last })
const SAMPLE = {
  firstmate: { ...st('firstmate', 'working'), age: 'now' },
  decks: [
    { lastAt: 0, mate: { ...st('alpha-mate', 'working', 'on track'), kind: 'secondmate' }, workers: [st('alpha-worker-1', 'waiting', 'need a call'), st('alpha-worker-2', 'stopped', 'window closed')] },
    { lastAt: 0, mate: { ...st('beta-mate', 'idle', 'all done'), kind: 'secondmate' }, workers: [st('beta-worker-1', 'idle', 'all done')] },
  ],
  messages: [],
}
const SAMPLE_LOG = [
  { at: 60000, from: 'firstmate', to: 'alpha-mate', dir: 'down', text: 'sample instruction' },
  { at: 0, from: 'alpha-worker-1', to: 'alpha-mate', dir: 'up', text: 'sample report' },
]
// One instruction and one report frozen mid-flight, so the sample shows both colours and a trail.
const FLIGHTS = [
  [{ from: 'firstmate', to: 'alpha-mate', dir: 'down' }, 2],
  [{ from: 'alpha-worker-1', to: 'alpha-mate', dir: 'up' }, 1],
]

export function sampleView(theme, cols) {
  const p = plan(SAMPLE, { now: 0, cols })
  const flights = FLIGHTS.map(([m, pos]) => Object.assign(makeFlight(flightPath(p, m), m, theme), { pos }))
  return { crew: SAMPLE, log: SAMPLE_LOG, now: 0, mode: 'collapse', theme, cols, paint: (key, rows, colours) => toBase64(paintTriplets(rows, key, flights, theme.lane.rgb, colours)) }
}

const hex = (n) => '#' + n.toString(16).padStart(6, '0')
const WRAP = 'truncate-end'

// The legend of every symbol, in the colours of the highlighted preset: one row per symbol, mark then meaning.
// A row is a list of segments { text, color?, dim? }. It is cut to the pane width like every other line.
// Synthetic text only.
export class Legend {
  constructor(theme) {
    this.theme = theme
  }

  rows() {
    const t = this.theme
    const id = identityOf(t, 0)
    const dots = (dir) => trailColours(t[dir].rgb, t.lane.rgb).map((rgb, i) => ({ text: DOT_MARKS[i], color: hex(rgb) }))
    const row = (marks, meaning) => [...marks, { text: '  ' + meaning, dim: true }]
    return [
      row([{ text: FIRSTMATE_MARK, color: t.working.text }], 'firstmate'),
      ...Object.entries({ working: 'working', idle: 'idle', waiting: 'waiting on the captain', stopped: 'stopped' }).map(([k, m]) => row([{ text: STATE[k].mark, color: t[k].text }], m)),
      row([{ text: DIR.down.mark, color: t.down.text }], 'instruction (log)'),
      row([{ text: DIR.up.mark, color: t.up.text }], 'report (log)'),
      row(dots('down'), 'instruction, moving down'),
      row(dots('up'), 'report, moving up'),
      row([{ text: '┬─', color: id?.text ?? t.lane.text }], 'second mate junction'),
      row([{ text: '│', color: t.lane.text }], 'lane'),
      [{ text: 'alpha-mate', color: id?.text, bold: true }, { text: id ? '  name colour = its deck' : '  no colour of its own here', dim: true }],
    ]
  }

  draw(ui, cols) {
    const { Text } = ui
    return [
      Text({ dimColor: true, wrap: WRAP, key: 'legend-rule', children: ['── legend ' + '─'.repeat(Math.max(0, cols - 10))] }),
      ...this.rows().map((segs, i) => {
        const cut = fitSegments(segs.map((s) => s.text), cols)
        return Text({ key: 'legend-' + i, wrap: WRAP, children: cut.map((text, j) => Text({ color: segs[j].color, bold: segs[j].bold, dimColor: segs[j].dim, children: [text] })) })
      }),
    ]
  }
}

// state: { saved, picked } are preset names. `press(name)` is what Enter on a preset does.
export function configurePane(ui, { saved, picked, cols = COLUMNS, press }) {
  const { Box, Text, Button } = ui
  return Box({
    flexDirection: 'column',
    children: [
      Text({ bold: true, wrap: WRAP, children: ['⎈ QUARTERDECK COLOURS'] }),
      Text({ dimColor: true, wrap: WRAP, children: ['arrows pick · Enter saves · Esc closes'] }),
      ...PRESET_NAMES.map((name) =>
        Button({
          key: PRESET_KEY + name,
          label: PRESETS[name].label + (name === saved ? '  (saved)' : ''),
          plain: true,
          ...(name === saved ? { autoFocus: true } : {}),
          onPress: () => press(name),
        }),
      ),
      Text({ dimColor: true, wrap: WRAP, children: ['── sample: ' + PRESETS[picked].label + ' ' + '─'.repeat(Math.max(0, cols - 13 - PRESETS[picked].label.length))] }),
      quarterdeck(ui, sampleView(themeOf(picked), cols)),
      ...new Legend(themeOf(picked)).draw(ui, cols),
    ],
  })
}
