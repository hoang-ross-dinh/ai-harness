// quarterdeck session: the one record of the mod's live state. It was 31 module-level variables of register.ts, read and
// written by the poll, the flights, the commands and the settings. One object: a module that changes a field names it
// `session.<field>`, and stopPolling resets the fields of an open pane in one place.
import type { BlinkStyle, Crew, DataSource, Message, Mode, Plan, Theme, Timer } from '../types.js'
import type { Flight } from '../view/anim.js'
import { createCache, type Cache } from '../data/reader.js'
import { DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE } from '../view/blink.js'
import { DEFAULT_REFRESH } from '../model/refresh.js'
import { DEFAULT_PRESET, DEFAULT_THEME } from '../view/theme.js'
import { COLUMNS } from '../view/text.js'

// What the pane draws: the crew with its log, or the one line that says why there is none.
export type Shown = { crew: Crew; log: Message[]; now: number; mode: Mode; error?: undefined } | { crew?: undefined; error: string; mode?: undefined }

interface Session {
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
  colours: string // the saved colour preset name; stored with $.store under `colours`
  theme: Theme // the preset the drawing and the flights use
  picked: string // the preset the picker has highlighted
  demo: boolean // the pane shows the demo: a mock data source, which draws its own mode and never touches `mode` or the store
  paneCols: number // the body width the pane last drew with: the flight plan uses it, so flights agree with the drawn lanes
  lastPlan: Plan | null // the plan of the current drawing: flight paths and blits use its rows
  flights: Flight[] // active flights: Flight instances (see view/anim.ts)
  frameTimer: Timer | undefined // the frame timer; runs only while a flight is active
  frames: number
  blink: string // the saved blink time name; stored with $.store under `blink`
  pickedBlink: string // the blink time the settings pane has highlighted
  speed: string // the saved blink speed (ms per step); stored with $.store under `blinkSpeed`
  pickedSpeed: string
  style: BlinkStyle // the saved blink style; stored with $.store under `blinkStyle`
  pickedStyle: BlinkStyle
  focused: string // the key of the element the ring holds in the settings pane (the row marker follows it)
  refresh: string // the saved record read interval name; stored with $.store under `refresh`
  pollMs: number // the interval the poll timer runs at now
}

export const session: Session = {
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
  colours: DEFAULT_PRESET, // the saved colour preset name; stored with $.store under `colours`
  theme: DEFAULT_THEME, // the preset the drawing and the flights use
  picked: DEFAULT_PRESET, // the preset the picker has highlighted
  demo: false, // the pane shows the demo: a mock data source, which draws its own mode and never touches `mode` or the store
  paneCols: COLUMNS, // the body width the pane last drew with: the flight plan uses it, so flights agree with the drawn lanes
  lastPlan: null, // the plan of the current drawing: flight paths and blits use its rows
  flights: [], // active flights: Flight instances (see view/anim.ts)
  frameTimer: undefined, // the frame timer; runs only while a flight is active
  frames: 0,
  blink: DEFAULT_BLINK, // the saved blink time name; stored with $.store under `blink`
  pickedBlink: DEFAULT_BLINK, // the blink time the settings pane has highlighted
  speed: DEFAULT_SPEED, // the saved blink speed (ms per step); stored with $.store under `blinkSpeed`
  pickedSpeed: DEFAULT_SPEED,
  style: DEFAULT_STYLE, // the saved blink style; stored with $.store under `blinkStyle`
  pickedStyle: DEFAULT_STYLE,
  focused: '', // the key of the element the ring holds in the settings pane (the row marker follows it)
  refresh: DEFAULT_REFRESH, // the saved record read interval name; stored with $.store under `refresh`
  pollMs: 0, // the interval the poll timer runs at now
}
