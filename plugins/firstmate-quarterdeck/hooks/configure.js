// quarterdeck colour picker: a pure drawing from the saved preset and the highlighted one to an element tree.
// It takes the element table `ui` and never `$`. The sample is the real quarterdeck drawing of an invented crew,
// painted in the highlighted preset, so it shows every mark, the lanes and both flight colours.
import { quarterdeck } from './draw.js'
import { flightPath, makeFlight, paintTriplets, toBase64 } from './anim.js'
import { COLUMNS, plan } from './layout.js'
import { PRESETS, PRESET_NAMES, themeOf } from './theme.js'

export const CONFIGURE_PANE = 'quarterdeck-configure'
export const PRESET_KEY = 'preset:'
export const PICKER_ROWS = 24 // title, hint, 4 presets, divider, then the sample (11 lines)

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

// state: { saved, picked } are preset names. `press(name)` is what Enter on a preset does.
export function configurePane(ui, { saved, picked, cols = COLUMNS, press }) {
  const { Box, Text, Button } = ui
  const WRAP = 'truncate-end'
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
    ],
  })
}
