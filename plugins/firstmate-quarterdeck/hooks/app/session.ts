// quarterdeck session: the one record of the mod's live state. It was 31 module-level variables of register.ts, read and
// written by the poll, the flights, the commands and the settings. One object: a module that changes a field names it
// `session.<field>`, and stopPolling (in poll.ts) resets the fields of an open pane in one place.
import type { BlinkStyle, Crew, DataSource, Message, Mode, Plan, Theme, Timer } from '../types.js'
import type { Flight } from '../view/anim.js'
import { createCache, type Cache } from '../data/reader.js'
import { DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE } from '../view/blink.js'
import { DEFAULT_REFRESH } from '../model/refresh.js'
import { DEFAULT_TIME } from '../model/time.js'
import { DEFAULT_BOX } from '../model/box.js'
import { DEFAULT_PRESET, DEFAULT_THEME } from '../view/theme.js'
import { COLUMNS } from '../view/text.js'

// What the pane draws: the crew with its log, or the one line that says why there is none.
export type Shown = { crew: Crew; log: Message[]; now: number; mode: Mode; error?: undefined } | { crew?: undefined; error: string; mode?: undefined }

// The seven settings of the settings pane. `saved` is what the store holds and what the drawing uses. `picked` is what the
// ring has highlighted in the pane (the sample follows it): the refresh row has none.
export interface Saved { preset: string; blink: string; speed: string; style: BlinkStyle; refresh: string; time: string; box: string }
export type Picked = Omit<Saved, 'refresh' | 'box'>

interface Session {
  saved: Saved // the saved preset name (stored under `colours`), blink time (`blink`), blink speed in ms per step (`blinkSpeed`), blink style (`blinkStyle`), record read interval name (`refresh`), log time format (`timeFormat`) and message rows of the box (`boxRows`)
  picked: Picked // what the settings pane has highlighted
  root: string // the firstmate home: the session working directory when it is one; empty means no polling
  dir: string // the session working directory last looked at, for the line of a directory that is no home
  timer: Timer | undefined // the refresh; runs only while the pane is open
  source: DataSource | null // the data source the pane reads: { read() }
  intervalOf: () => number // the refresh interval in ms, asked at each refresh
  busy: boolean // one poll at a time
  busyAt: number
  seq: number
  crew: Crew | null // last good buildCrew result, the base of the next diff
  shown: Shown | null // what the pane draws: { crew, log } or { error }
  cache: Cache // the reader cache of the home last started; a new home gets a new cache
  cachedRoot: string
  mode: Mode // or 'cap'; stored with $.store
  theme: Theme // the preset the drawing and the flights use
  demo: boolean // the pane shows the demo: a mock data source, which draws its own mode and never touches `mode` or the store
  paneCols: number // the body width the pane last drew with: the flight plan uses it, so flights agree with the drawn lanes
  paneRows: number | undefined // the rows the host gave the pane when it last drew: the plan cuts the map to them, and the flight plan uses it too
  lastPlan: Plan | null // the plan of the current drawing: flight paths and blits use its rows
  flights: Flight[] // active flights: Flight instances (see view/anim.ts)
  frameTimer: Timer | undefined // the frame timer; runs only while a flight is active
  frames: number
  focused: string // the key of the element the ring holds in the settings pane (the row marker follows it)
  pollMs: number // the interval the poll timer runs at now
}

export const session: Session = {
  saved: { preset: DEFAULT_PRESET, blink: DEFAULT_BLINK, speed: DEFAULT_SPEED, style: DEFAULT_STYLE, refresh: DEFAULT_REFRESH, time: DEFAULT_TIME, box: DEFAULT_BOX },
  picked: { preset: DEFAULT_PRESET, blink: DEFAULT_BLINK, speed: DEFAULT_SPEED, style: DEFAULT_STYLE, time: DEFAULT_TIME },
  root: '', // the firstmate home: the session working directory when it is one; empty means no polling
  dir: '', // the session working directory last looked at, for the line of a directory that is no home
  timer: undefined, // the refresh; runs only while the pane is open
  source: null, // the data source the pane reads: { read() }
  intervalOf: () => 0, // the refresh interval in ms, asked at each refresh
  busy: false, // one poll at a time
  busyAt: 0,
  seq: 0,
  crew: null, // last good buildCrew result, the base of the next diff
  shown: null, // what the pane draws: { crew, log } or { error }
  cache: createCache(), // the reader cache of the home last started; a new home gets a new cache
  cachedRoot: '',
  mode: 'collapse', // or 'cap'; stored with $.store
  theme: DEFAULT_THEME, // the preset the drawing and the flights use
  demo: false, // the pane shows the demo: a mock data source, which draws its own mode and never touches `mode` or the store
  paneCols: COLUMNS, // the body width the pane last drew with: the flight plan uses it, so flights agree with the drawn lanes
  paneRows: undefined, // the rows the host gave the pane when it last drew: the plan cuts the map to them, and the flight plan uses it too
  lastPlan: null, // the plan of the current drawing: flight paths and blits use its rows
  flights: [], // active flights: Flight instances (see view/anim.ts)
  frameTimer: undefined, // the frame timer; runs only while a flight is active
  frames: 0,
  focused: '', // the key of the element the ring holds in the settings pane (the row marker follows it)
  pollMs: 0, // the interval the poll timer runs at now
}
