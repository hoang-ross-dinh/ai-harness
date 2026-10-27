// quarterdeck sample: four lines of the real drawing of an invented crew, painted in a preset, for the settings pane.
// Synthetic data only. Pure, takes the element table `ui`.
import type { Crew, LogMessage, Message, Reversed, State, Station as StationData, Theme, Ui } from '../types.js'
import { Deck, LogRow, Station } from './draw.js'
import { flightPath, makeFlight, paintTriplets, toBase64 } from './anim.js'
import { COLUMNS } from './text.js'
import { plan } from './plan.js'
import { timeText } from '../model/time.js'

export const SAMPLE_RECEIVER = 'alpha-mate' // the name that blinks in the sample: the flight down to it arrives there

const st = (id: string, state: State, last = ''): StationData => ({ id, name: id, kind: 'ship', state, age: '1m', last })
// The sample mate and worker have no report, so each is one line and the sample stays 4 lines.
const SAMPLE: Crew = {
  firstmate: { ...st('firstmate', 'working'), age: 'now' },
  decks: [{ lastAt: 0, mate: { ...st('alpha-mate', 'working'), kind: 'secondmate' }, workers: [st('alpha-worker-1', 'waiting')] }],
  messages: [],
}
const SAMPLE_NOW = new Date(2026, 0, 2, 10, 0, 0).getTime() // a fixed instant: the sample log line is 42 minutes old at it
const SAMPLE_MESSAGE: LogMessage = { at: SAMPLE_NOW - 42 * 60 * 1000, from: 'firstmate', fromRole: 'fm', to: 'alpha-mate', toRole: 'sm', dir: 'down', text: 'new task' }
// One instruction and one report frozen mid-flight, so the sample shows both colours and a trail.
const FLIGHTS: [Pick<Message, 'from' | 'to' | 'dir'>, number][] = [
  [{ from: 'firstmate', to: 'alpha-mate', dir: 'down' }, 2],
  [{ from: 'alpha-worker-1', to: 'alpha-mate', dir: 'up' }, 1],
]

// The 4 lines of the sample: the lanes Raster (3 rows) beside the firstmate, the second mate and its worker, then one log line
// whose time follows `time` (the highlighted Time choice).
// The firstmate line sits on the fan-out row of the lanes, which is how 3 lane rows serve 3 lines.
export function sampleLines(ui: Ui, theme: Theme, cols: number, reversed: (id: string) => Reversed = () => false, time?: string) {
  const { Box, Raster } = ui
  const p = plan(SAMPLE, { now: 0, cols, gap: 1 })
  const flights = FLIGHTS.map(([m, pos]) => Object.assign(makeFlight(flightPath(p, m as Message)!, m as Message, theme), { pos })) // the sample message has no id and no time, and the flight reads neither
  const cells = toBase64(paintTriplets(p.lanes, 'lanes', flights, theme.lane.rgb, p.graph!.colours(theme)))
  return [
    Box({
      flexDirection: 'row',
      children: [
        Raster({ key: 'lanes', columns: p.gutter, rows: p.lanes.length, cells }),
        Box({
          flexDirection: 'column',
          flexGrow: 1,
          children: [new Station(SAMPLE.firstmate, { firstmate: true, theme, reversed: reversed('firstmate') }).draw(ui, 'fm', cols - p.gutter), ...new Deck(p.decks[0]!, 0, theme, reversed).draw(ui, cols, p.gutter)],
        }),
      ],
    }),
    new LogRow(SAMPLE_MESSAGE, 0, theme, timeText(SAMPLE_MESSAGE.at, SAMPLE_NOW, time)).draw(ui, cols),
  ]
}
