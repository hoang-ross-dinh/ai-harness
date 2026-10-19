// quarterdeck: live, read-only view of firstmate, second mates and workers. Active only with FM_QUARTERDECK=1.
import type { EngineInterface as Host, On, RenderElement } from 'claude-code'
import type { BlinkStyle, Crew, DataSource, Dir, Message, Mode, Plan, SettingsUi, Theme } from './types.js'
import { buildCrew, diffMessages } from './model/crew.js'
import { createCache, safeHome } from './data/reader.js'
import { fileSource } from './data/source.js'
import { quarterdeck } from './view/draw.js'
import { MockDataSource } from './data/mock.js'
import { TOUR } from './data/scenario.js'
import { DEFAULT_REFRESH, refreshMs, refreshName } from './model/refresh.js'
import { BLINK_KEY, LEGEND_KEY, LEGEND_PANE, LEGEND_ROWS, PICKER_ROWS, PRESET_KEY, SETTINGS_PANE, settingsPane, SPEED_KEY, STYLE_KEY } from './view/settings-pane.js'
import { SAMPLE_RECEIVER } from './view/sample.js'
import { legendPane } from './view/legend.js'
import { DEFAULT_PRESET, DEFAULT_THEME, PRESET_NAMES, PRESETS, presetName, themeOf } from './view/theme.js'
import { COLUMNS, MIN_COLS, NO_READ, noHome, READING } from './view/text.js'
import { fit } from './view/width.js'
import { plan } from './view/plan.js'
import { Blinks, DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, blinkLook, blinkMs, blinkName, speedMs, speedName, styleName } from './view/blink.js'
import { FRAME_MS, Flight, flightPath, paintTriplets, scheduleRelays, toBase64 } from './view/anim.js'

const PANE = 'quarterdeck'
// The width the pane draws to: the body width the host reports, at least MIN_COLS and with no upper limit. COLUMNS (50) is
// only the width asked at open.
const bodyCols = (e: { props?: { bodyColumns?: number } }) => {
  const w = Math.floor(e.props?.bodyColumns ?? NaN)
  return Number.isFinite(w) ? Math.max(MIN_COLS, w) : COLUMNS
}

const BUSY_MS = 10000 // a poll running longer than this is treated as hung
const DEMO_MS = 100 // the demo refresh: fixed, the Refresh setting is for the live pane

let root = '' // the firstmate home: the session working directory when it is one; empty means no polling
let dir = '' // the session working directory last looked at, for the line of a directory that is no home
interface Timer { cancel(): void }
// What the pane draws: the crew with its log, or the one line that says why there is none.
type Shown = { crew: Crew; log: Message[]; now: number; mode: Mode; error?: undefined } | { crew?: undefined; error: string; mode?: undefined }

let timer: Timer | undefined // the refresh; runs only while the pane is open
let source: DataSource | null = null // the data source the pane reads: { read() }
let intervalOf = () => 0 // the refresh interval in ms, asked at each refresh
let busy = false // one poll at a time
let busyAt = 0
let seq = 0
let crew: Crew | null = null // last good buildCrew result, the base of the next diff
let shown: Shown | null = null // what the pane draws: { crew, log } or { error }
let cache = createCache() // the reader cache of the home last started; a new home gets a new cache
let cachedRoot = ''
let mode: Mode = 'collapse' // or 'cap'; stored with $.store
let colours: string = DEFAULT_PRESET // the saved colour preset name; stored with $.store under `colours`
let theme = DEFAULT_THEME // the preset the drawing and the flights use
let picked: string = DEFAULT_PRESET // the preset the picker has highlighted
let demo = false // the pane shows the demo: a mock data source, which draws its own mode and never touches `mode` or the store
let paneCols = COLUMNS // the body width the pane last drew with: the flight plan uses it, so flights agree with the drawn lanes
let lastPlan: Plan | null = null // the plan of the current drawing: flight paths and blits use its rows
let flights: Flight[] = [] // active flights: Flight instances (see view/anim.ts)
let frameTimer: Timer | undefined // the frame timer; runs only while a flight is active
let frames = 0
let blink: string = DEFAULT_BLINK // the saved blink time name; stored with $.store under `blink`
let pickedBlink: string = DEFAULT_BLINK // the blink time the settings pane has highlighted
let speed: string = DEFAULT_SPEED // the saved blink speed (ms per step); stored with $.store under `blinkSpeed`
let pickedSpeed: string = DEFAULT_SPEED
let style: BlinkStyle = DEFAULT_STYLE // the saved blink style; stored with $.store under `blinkStyle`
let pickedStyle: BlinkStyle = DEFAULT_STYLE
let focused = '' // the key of the element the ring holds in the settings pane (the row marker follows it)
let refresh: string = DEFAULT_REFRESH // the saved record read interval name; stored with $.store under `refresh`
let pollMs = 0 // the interval the poll timer runs at now
const MAX_FLIGHTS = 6 // a burst shows its newest flights only
const PANE_CHECK_FRAMES = 12 // while a flight runs, ask whether the pane is still open about once a second

// --- flights ---

function paint(key: string, rows: string[], colours?: number[][]) {
  return toBase64(paintTriplets(rows, key, flights, theme.lane.rgb, colours))
}

function rowsOf(key: string) {
  if (!lastPlan) return null
  return key === 'lanes' ? lastPlan.lanes : null
}

// Repaint the named Rasters in place. A denied blit (not mounted yet, resized) is skipped: the next frame or drawing repaints.
async function paintKeys($: Host, keys: Set<string>) {
  for (const key of keys) {
    const rows = rowsOf(key)
    if (rows) await $.ui.blit({ requestId: PANE, key, cells: paint(key, rows, lastPlan!.graph?.colours(theme)), columns: [...rows[0]!].length, rows: rows.length })
  }
}

// The blinking names of one drawing. One timer serves every blinking receiver: it wakes at the next change of any of them,
// so each step falls 250 ms after its own arrival. `now` is the time of the last arrival or wake, and the drawing reads
// the phase at that time. The live pane and the sample of the settings pane each have one.
class Blinker {
  pane?: string
  now: number
  blinks!: Blinks
  timer?: Timer

  constructor(ms: number, step: number, pane?: string) {
    this.pane = pane // the pane that shows this blink, when it has its own: its timer ends with the pane
    this.now = 0
    this.setMs(ms, step)
  }

  setMs(ms: number, step: number) {
    this.stop()
    this.blinks = new Blinks(ms, step)
  }

  // false while the name is normal, else { style, dir } for the drawing
  look(id: string, style: BlinkStyle, theme: Theme) {
    return blinkLook(this.blinks, id, this.now, style, theme)
  }

  stop() {
    this.timer?.cancel()
    this.timer = undefined
    this.blinks?.clear()
  }
}

// A message arrived at `id`: its name starts to blink, or starts again. (`$` is never passed to a method, so these are
// functions of the mod, not methods of Blinker.)
async function arrive($: Host, b: Blinker, id: string, dir: Dir) {
  b.now = await $.clock.now()
  b.blinks.start(id, b.now, dir)
  $.ui.invalidate('ui.render') // also with blink off: the settings pane names the highlighted time in its sample line
  schedule($, b) // sets no timer when no name blinks (blink off)
}

function schedule($: Host, b: Blinker) {
  b.timer?.cancel()
  b.timer = undefined
  const wait = b.blinks.untilNext(b.now)
  if (wait === null) return
  b.timer = $.clock.after(wait, async () => {
    b.timer = undefined
    if (b.pane && !(await paneUp($, b.pane))) return b.stop() // a pane closed with Escape skips the ui.close hook
    b.now = await $.clock.now()
    b.blinks.prune(b.now)
    $.ui.invalidate('ui.render')
    schedule($, b)
  })
}

const live = new Blinker(blinkMs(DEFAULT_BLINK), speedMs(DEFAULT_SPEED)) // the names that blink in the pane
const sample = new Blinker(blinkMs(DEFAULT_BLINK), speedMs(DEFAULT_SPEED), SETTINGS_PANE) // the name that blinks in the sample of the settings pane

async function frame($: Host) {
  try {
    if (++frames % PANE_CHECK_FRAMES === 0 && !(await paneIsUp($))) {
      stopPolling()
      return
    }
    const touched = new Set<string>()
    const arrived: Flight['msg'][] = []
    for (const f of flights) {
      if (f.step()) arrived.push(f.msg)
      touched.add(f.key)
    }
    flights = flights.filter((f) => !f.gone)
    if (!flights.length) {
      frameTimer?.cancel()
      frameTimer = undefined
    }
    await paintKeys($, touched)
    // the pane closed during the paint (Escape skips the ui.close hook): no blink starts after the close
    if (!source || (arrived.length && !(await paneIsUp($)))) return stopPolling()
    for (const m of arrived) await arrive($, live, m.to, m.dir)
  } catch {
    // a failed frame is skipped
  }
}

function startFrames($: Host) {
  if (!frameTimer && flights.length) frameTimer = $.clock.every(FRAME_MS, () => void frame($))
}

function stopFlights() {
  frameTimer?.cancel()
  frameTimer = undefined
  flights = []
  frames = 0
}

const paneUp = async ($: Host, id: string) => (await $.ui.panes()).some((p) => p.id === id)
const paneIsUp = ($: Host) => paneUp($, PANE)

// Take a new crew into the drawing: diff it against the last one, plan the layout and make the flights.
// The caller redraws and starts the frame timer.
// Both the live poll and the demo come through here, so they share one drawing path.
function ingest(next: Crew, now: number, viewMode: Mode) {
  const d = diffMessages(crew, next, now)
  crew = next
  shown = { crew: next, log: d.log, now, mode: viewMode }
  lastPlan = plan(next, { mode: viewMode, now, cols: paneCols })
  // The layout may have changed: a flight moves to its hop's new cells, and one whose hop is not drawn any more is dropped.
  flights = flights.map((f) => f.follow(lastPlan!)).filter((f): f is Flight => f !== null)
  // One flight per hop and direction (d.flights is newest first), and at most MAX_FLIGHTS alive, the newest winning.
  const seen = new Set<string>()
  const fresh: Flight[] = []
  for (const m of d.flights) {
    const path = flightPath(lastPlan, m)
    const id = path && path.id + '|' + m.dir
    if (path && !seen.has(id!)) {
      seen.add(id!)
      fresh.push(new Flight(path, m, theme))
    }
  }
  flights = [...fresh, ...flights].slice(0, MAX_FLIGHTS)
  scheduleRelays(flights, new Set(fresh)) // a relay waits for the flight before it
}

async function poll($: Host) {
  try {
    // The engine's own record says whether the pane is open, so a close that skips the
    // ui.close hook (Escape, unload) still stops the timer. It runs before the busy guard,
    // so a hung read cannot keep a closed pane's timer alive.
    if (!(await paneIsUp($))) {
      stopPolling()
      return
    }
    // A new interval takes effect here, at the next refresh: the timer is set again at the new period.
    if (timer && pollMs !== intervalOf()) {
      timer.cancel()
      pollMs = intervalOf()
      timer = $.clock.every(pollMs, () => void poll($))
    }
    const now = await $.clock.now()
    if (busy && now - busyAt < BUSY_MS) return
    busy = true
    busyAt = now
    const mine = ++seq
    try {
      const files = await source!.read()
      if (!timer) return // the pane closed during the read
      if (files) {
        const viewMode = source!.mode ?? mode // a source may set the layout mode (the demo does)
        if (shown?.mode && shown.mode !== viewMode) stopFlights() // another layout: flights belong to the old one
        ingest(buildCrew(files, now), now, viewMode)
      } else if (!shown) {
        shown = { error: NO_READ } // keep polling: the home may appear later
      }
      $.ui.invalidate('ui.render')
      startFrames($)
    } finally {
      if (seq === mine) busy = false
    }
  } catch {
    // keep the last known crew; the next tick tries again
  }
}

// The session working directory is a firstmate home when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. A second
// mate home counts too and shows its own records. Read at each open of the live pane, because `/cd` may move the session.
// Sets `dir` and returns the home, or '' when the directory is not one.
async function findHome($: Host) {
  dir = ''
  try {
    dir = (await $.session.cwd()) || ''
    if (safeHome(dir) && (await $.fs.exists(dir + '/bin/fm-session-start.sh')) && (await $.fs.exists(dir + '/AGENTS.md'))) return dir
  } catch {
    // no working directory or an unreadable one: no home
  }
  return ''
}

// Start the pane on a data source: read at once, then every `interval()` ms.
async function startPane($: Host, src: DataSource, interval: () => number) {
  if (timer) return
  crew = null // the first poll after opening fills the log and flies nothing
  source = src
  intervalOf = interval
  pollMs = interval()
  timer = $.clock.every(pollMs, () => void poll($))
  void poll($)
}

// The live pane: the files of the firstmate home, at the refresh the settings give.
async function startPolling($: Host) {
  if (!safeHome(root)) return
  if (root !== cachedRoot) {
    cache = createCache() // the last good texts and the route list belong to one home
    cachedRoot = root
  }
  await startPane($, fileSource($, root, cache), () => refreshMs(refresh))
}

function stopPolling() {
  timer?.cancel()
  timer = undefined
  source = null
  demo = false
  live.stop()
  crew = null
  shown = null
  lastPlan = null
  stopFlights()
}

// Open the demo: the same pane, fed by a mock data source that plays the tour as raw records, at a fixed fast refresh.
async function playDemo($: Host) {
  demo = true
  await startPane($, new MockDataSource(TOUR, () => $.clock.now()), () => DEMO_MS)
}

// A new mode redraws at once: flights belong to the old layout.
function applyMode($: Host, next: Mode) {
  mode = next
  stopFlights()
  if (shown?.crew) {
    shown = { ...shown, mode }
    lastPlan = plan(shown.crew, { mode, now: shown.now, cols: paneCols })
  }
  $.ui.invalidate('ui.render')
}

// A new preset redraws at once: the live flights take its colours, and the next drawing paints the lanes in it.
function applyColours($: Host, name: string) {
  colours = name
  theme = themeOf(name)
  flights = flights.map((f) => f.recolour(theme))
  $.ui.invalidate('ui.render')
}

// The sample of the settings pane blinks its receiver for the highlighted blink time, at the opening and at each move
// of the ring onto a blink choice.
async function restartSample($: Host) {
  sample.setMs(blinkMs(pickedBlink), speedMs(pickedSpeed))
  await arrive($, sample, SAMPLE_RECEIVER, 'down') // the sample name gets an instruction
}

// Enter on a blink time: save it, apply it and close the pane, like a preset.
async function chooseBlink($: Host, name: string) {
  try {
    await $.store.set('blink', name)
    blink = name
    live.setMs(blinkMs(name), speedMs(speed))
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

// Enter on a blink speed or style: save it, apply it and close the pane, like the blink time.
async function chooseSpeed($: Host, name: string) {
  try {
    await $.store.set('blinkSpeed', name)
    speed = name
    live.setMs(blinkMs(blink), speedMs(name))
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

async function chooseStyle($: Host, name: string) {
  try {
    await $.store.set('blinkStyle', name)
    style = name as BlinkStyle
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

// Enter on a refresh interval: save it and close the pane. The poll timer takes it at its next refresh.
async function chooseRefresh($: Host, name: string) {
  try {
    await $.store.set('refresh', name)
    refresh = name
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

// Enter on the Legend… button: the legend opens in a pane of its own and the settings pane closes. The close and the open are
// started together, with no await before either: the open then answers the person's press (placed at any width), and the
// new pane gets the keyboard because the old one no longer holds it (checked live: opened after the close was awaited, the
// legend was placed but had no keyboard). Esc on the legend brings the settings pane back (see the ui.close hook).
async function openLegend($: Host) {
  sample.stop()
  try {
    const [, opened] = await Promise.all([$.ui.close({ id: SETTINGS_PANE }), $.ui.open({ id: LEGEND_PANE, title: 'Quarterdeck legend', focus: true, closeOnEscape: true, rows: LEGEND_ROWS, columns: COLUMNS })])
    // IF the host does not place the legend, THEN no pane is left hidden: it is closed and the settings pane comes back.
    if (!opened?.isPlaced) {
      await $.ui.close({ id: LEGEND_PANE })
      if ((await openSettings($)).isPlaced) await restartSample($)
    }
  } catch {
    // a refused open or close: nothing more to do
  }
}

// Back from the legend, by Esc or by the Back button: the settings pane opens with the ring on Legend…, started in the same tick
// as the close of the legend (`closing`, a promise). The host places an open that answers a press at any width and one that
// answers Esc only from 110 columns (checked live), so IF the pane is not placed, THEN it is closed again: the person is left
// with no pane and no hidden one. Exported for the test.
export async function backFromLegend($: Host, closing: Promise<unknown>) {
  focused = LEGEND_KEY
  const opening = openSettings($)
  closing.catch(() => {}) // a refused close is seen below, and must not be an unhandled rejection when the open fails first
  try {
    const opened = await opening
    await closing
    if (opened.isPlaced) await restartSample($)
    else await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a refused open or close: nothing more to do
  }
}

const openSettings = ($: Host) => $.ui.open({ id: SETTINGS_PANE, title: 'Quarterdeck settings', focus: true, closeOnEscape: true, rows: PICKER_ROWS, columns: COLUMNS })

// Enter on a preset: save it, apply it and close the picker. This is the mod's only write, and it writes the choice only.
async function choose($: Host, name: string) {
  try {
    await $.store.set('colours', name) // a failed write leaves the picker open and the old preset in force
    applyColours($, name)
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

export function register(on: On) {
  // Activation gate: set once per session from FM_QUARTERDECK; every other hook checks it first.
  let active = false

  on('session.start', async ($, e, next) => {
    stopPolling()
    active = (await $.env.get('FM_QUARTERDECK')) === '1'
    if (!active) return next(e)
    mode = (await $.store.get('mode')) === 'cap' ? 'cap' : 'collapse'
    colours = presetName(await $.store.get('colours')) ?? DEFAULT_PRESET
    sample.stop()
    theme = themeOf(colours)
    blink = blinkName(await $.store.get('blink')) ?? DEFAULT_BLINK
    speed = speedName(await $.store.get('blinkSpeed')) ?? DEFAULT_SPEED // a store of an older round has neither key
    style = styleName(await $.store.get('blinkStyle')) ?? DEFAULT_STYLE
    live.setMs(blinkMs(blink), speedMs(speed))
    // One warning per session when the on switch is set in a directory that is no firstmate home (not on stdout: it would
    // break the screen). The live pane then shows the same text as its one line.
    root = await findHome($)
    if (!root) $.ui.toast(noHome(dir))
    refresh = refreshName(await $.store.get('refresh')) ?? DEFAULT_REFRESH
    await $.command.register({ name: 'quarterdeck', description: 'Open or close the quarterdeck', immediate: true })
    await $.command.register({ name: 'quarterdeck-demo', description: 'Open or close the quarterdeck demo (invented crew)', immediate: true })
    await $.command.register({ name: 'quarterdeck-settings', description: 'Open the quarterdeck settings: /quarterdeck-settings [preset]', immediate: true })
    return next(e)
  })

  on('command.run', { command: 'quarterdeck' }, async ($, e, next) => {
    if (!active) return next(e)
    const arg = e.args.trim()
    if ((arg === 'cap' || arg === 'collapse') && demo && (await paneIsUp($))) return { text: 'quarterdeck: the demo is running, close it first' }
    if (arg === 'cap' || arg === 'collapse') {
      await $.store.set('mode', arg)
      applyMode($, arg)
      return { text: arg === 'cap' ? 'quarterdeck: cap mode, 2 workers per deck' : 'quarterdeck: collapse mode, quiet decks on one line' }
    }
    if (arg) return { text: 'usage: /quarterdeck [cap|collapse]' }
    if (await paneIsUp($)) {
      const wasDemo = !!demo
      await $.ui.close({ id: PANE })
      if (!wasDemo) return {}
    }
    stopPolling() // a demo left by an Escape close must not draw into the live pane
    root = await findHome($)
    await $.ui.open({ id: PANE, title: 'Quarterdeck', closeOnEscape: true, columns: COLUMNS })
    await startPolling($)
    return {}
  })

  on('command.run', { command: 'quarterdeck-demo' }, async ($, e, next) => {
    if (!active) return next(e)
    if (await paneIsUp($)) {
      const wasDemo = demo
      await $.ui.close({ id: PANE }) // the ui.close hook stops the demo or the live poll
      if (wasDemo) return {}
    }
    stopPolling()
    await $.ui.open({ id: PANE, title: 'Quarterdeck demo', closeOnEscape: true, columns: COLUMNS })
    await playDemo($)
    return {}
  })

  on('command.run', { command: 'quarterdeck-settings' }, async ($, e, next) => {
    if (!active) return next(e)
    const arg = e.args.trim()
    if (arg) {
      const name = presetName(arg)
      if (!name) return { text: 'usage: /quarterdeck-settings [' + PRESET_NAMES.join('|') + ']' }
      await $.store.set('colours', name)
      applyColours($, name)
      return { text: 'quarterdeck: colours set to ' + PRESETS[name]!.label }
    }
    const [legendUp, settingsUp] = [await paneUp($, LEGEND_PANE), await paneUp($, SETTINGS_PANE)]
    if (legendUp || settingsUp) {
      sample.stop()
      if (legendUp) await $.ui.close({ id: LEGEND_PANE }) // a close by the plugin: the settings pane does not come back
      if (settingsUp) await $.ui.close({ id: SETTINGS_PANE })
      return {}
    }
    picked = colours
    pickedBlink = blink
    pickedSpeed = speed
    pickedStyle = style
    focused = PRESET_KEY + colours // the saved preset holds the ring at the opening
    await openSettings($)
    await restartSample($)
    return {}
  })

  // The ring moves onto a choice: the sample follows it. A row the ring leaves without Enter goes back to its saved value
  // (and the sample with it). The ring walks every choice of every row with the arrows and Tab alike.
  on('ui.focus', { requestId: SETTINGS_PANE }, async ($, e, next) => {
    // `element` is the key of the element taking the ring; the test harness hands a `$.ui.focus` call over as `key`.
    const el = e.element ?? (e as { key?: string }).key ?? ''
    if (active) {
      const is = (prefix: string) => el.startsWith(prefix)
      if (!is(PRESET_KEY)) picked = colours
      if (!is(BLINK_KEY)) pickedBlink = blink
      if (!is(SPEED_KEY)) pickedSpeed = speed
      if (!is(STYLE_KEY)) pickedStyle = style
      if (is(PRESET_KEY)) picked = presetName(el.slice(PRESET_KEY.length)) ?? picked
      if (is(BLINK_KEY)) pickedBlink = blinkName(el.slice(BLINK_KEY.length)) ?? pickedBlink
      if (is(SPEED_KEY)) pickedSpeed = speedName(el.slice(SPEED_KEY.length)) ?? pickedSpeed
      if (is(STYLE_KEY)) pickedStyle = styleName(el.slice(STYLE_KEY.length)) ?? pickedStyle
      focused = el
      $.ui.invalidate('ui.render')
      await restartSample($) // the sample blinks for the highlighted blink time, speed and style, the saved ones off their rows
    }
    return next(e)
  })

  on('ui.close', async ($, e, next) => {
    // Esc on the legend (a close by the person): the settings pane comes back (backFromLegend)
    if (active && e.id === LEGEND_PANE && e.origin?.kind === 'person') {
      const closing = next(e)
      await backFromLegend($, closing)
      return closing
    }
    if (active && e.id === SETTINGS_PANE) sample.stop() // Escape or a close from outside: the sample blink ends with its pane
    if (!active || e.id !== PANE) return next(e)
    try {
      return await next(e)
    } finally {
      stopPolling()
    }
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (active && e.requestId === SETTINGS_PANE) {
      const cols = bodyCols(e)
      return settingsPane($.ui.resolve(e) as unknown as SettingsUi, { saved: colours, picked, blink, pickedBlink, speed, pickedSpeed, style, pickedStyle, refresh, reversed: (id) => sample.look(id, pickedStyle, themeOf(picked)), focused, cols, bodyRows: e.props?.scroll?.bodyRows, press: (name) => void choose($, name), pressLegend: () => void openLegend($), pressBlink: (name) => void chooseBlink($, name), pressSpeed: (name) => void chooseSpeed($, name), pressStyle: (name) => void chooseStyle($, name), pressRefresh: (name) => void chooseRefresh($, name) }) as RenderElement
    }
    if (active && e.requestId === LEGEND_PANE) return legendPane($.ui.resolve(e) as unknown as SettingsUi, { theme: themeOf(colours), cols: bodyCols(e), pressBack: () => void backFromLegend($, $.ui.close({ id: LEGEND_PANE })) }) as RenderElement
    if (!active || e.requestId !== PANE) return next(e)
    const ui = $.ui.resolve(e) as unknown as SettingsUi
    const line = (text: string, dim?: boolean) => ui.Text({ wrap: 'truncate-end', dimColor: dim, children: [text] }) as RenderElement
    if (!demo && !root) return line(fit(noHome(dir), bodyCols(e)))
    if (!shown) return line(READING, true)
    if (!shown.crew) return line(shown.error)
    // Draw to the body width the host reports, so no line depends on the host's cut.
    const cols = bodyCols(e)
    if (cols !== paneCols) {
      paneCols = cols
      lastPlan = plan(shown.crew, { mode: shown.mode, now: shown.now, cols })
      flights = flights.map((f) => f.follow(lastPlan!)).filter((f): f is Flight => f !== null)
    }
    return quarterdeck(ui, { ...shown, paint, cols, theme, reversed: (id) => live.look(id, style, theme) }) as RenderElement
  })
}
