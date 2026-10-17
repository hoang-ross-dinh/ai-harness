// quarterdeck: live, read-only view of firstmate, second mates and workers. Active only with FM_QUARTERDECK=1.
import { buildCrew, diffMessages } from './feed.js'
import { createCache, readFiles, safeHome } from './reader.js'
import { quarterdeck } from './draw.js'
import { startDemo } from './demo.js'
import { SETTINGS_PANE, PICKER_ROWS, PRESET_KEY, settingsPane } from './settings.js'
import { DEFAULT_PRESET, DEFAULT_THEME, PRESET_NAMES, PRESETS, presetName, themeOf } from './theme.js'
import { BAD_HOME, COLUMNS, MIN_COLS, NO_HOME, NO_READ, READING, plan } from './layout.js'
import { Blinks, DEFAULT_BLINK, blinkMs, blinkName } from './blink.js'
import { FRAME_MS, Flight, flightPath, paintTriplets, scheduleRelays, toBase64 } from './anim.js'

const PANE = 'quarterdeck'
const POLL_MS = 2000

const BUSY_MS = 10000 // a poll running longer than this is treated as hung

let root = '' // the firstmate home: FM_QUARTERDECK_HOME is the only source; empty means no polling
let timer // the 2 s refresh; runs only while the pane is open
let busy = false // one poll at a time
let busyAt = 0
let seq = 0
let crew = null // last good buildCrew result, the base of the next diff
let shown = null // what the pane draws: { crew, log } or { error }
const cache = createCache()
let mode = 'collapse' // or 'cap'; stored with $.store
let colours = DEFAULT_PRESET // the saved colour preset name; stored with $.store under `colours`
let theme = DEFAULT_THEME // the preset the drawing and the flights use
let picked = DEFAULT_PRESET // the preset the picker has highlighted
let demo // the running demo's handle; the demo draws the script's own mode and never touches `mode` or the store
let lastPlan = null // the plan of the current drawing: flight paths and blits use its rows
let flights = [] // active flights: Flight instances (see anim.js)
let frameTimer // the frame timer; runs only while a flight is active
let frames = 0
let blink = DEFAULT_BLINK // the saved blink time name; stored with $.store under `blink`
let blinks = new Blinks(blinkMs(blink)) // the receivers whose name blinks now
let blinkNow = 0 // the time the blink phases are read at: the last arrival or wake of the blink timer
let blinkTimer // the one blink timer; runs only while a receiver blinks
const MAX_FLIGHTS = 6 // a burst shows its newest flights only
const PANE_CHECK_FRAMES = 12 // while a flight runs, ask whether the pane is still open about once a second

// --- flights ---

function paint(key, rows, colours) {
  return toBase64(paintTriplets(rows, key, flights, theme.lane.rgb, colours))
}

function rowsOf(key) {
  if (!lastPlan) return null
  return key === 'lanes' ? lastPlan.lanes : null
}

// Repaint the named Rasters in place. A denied blit (not mounted yet, resized) is skipped: the next frame or drawing repaints.
async function paintKeys($, keys) {
  for (const key of keys) {
    const rows = rowsOf(key)
    if (rows) await $.ui.blit({ requestId: PANE, key, cells: paint(key, rows, lastPlan.graph?.colours(theme)), columns: [...rows[0]].length, rows: rows.length })
  }
}

// A message arrived at `id`: its name starts to blink, or starts again. One timer serves every blinking receiver: it
// wakes at the next change of any of them, so each step falls 250 ms after its own arrival. `blinkNow` is the time of the
// last arrival or wake, and the drawing reads the phase at that time.
async function arrive($, id) {
  blinkNow = await $.clock.now()
  blinks.start(id, blinkNow)
  if (blinks.untilNext(blinkNow) === null) return // blink off
  $.ui.invalidate('ui.render')
  scheduleBlink($)
}

function scheduleBlink($) {
  blinkTimer?.cancel()
  blinkTimer = undefined
  const wait = blinks.untilNext(blinkNow)
  if (wait === null) return
  blinkTimer = $.clock.after(wait, async () => {
    blinkTimer = undefined
    blinkNow = await $.clock.now()
    blinks.prune(blinkNow)
    $.ui.invalidate('ui.render')
    scheduleBlink($)
  })
}

function stopBlinks() {
  blinkTimer?.cancel()
  blinkTimer = undefined
  blinks.clear()
}

async function frame($) {
  try {
    if (++frames % PANE_CHECK_FRAMES === 0 && !(await paneIsUp($))) {
      stopPolling()
      return
    }
    const touched = new Set()
    const arrived = []
    for (const f of flights) {
      if (f.step()) arrived.push(f.msg.to)
      touched.add(f.key)
    }
    flights = flights.filter((f) => !f.gone)
    if (!flights.length) {
      frameTimer?.cancel()
      frameTimer = undefined
    }
    await paintKeys($, touched)
    for (const id of arrived) await arrive($, id)
  } catch {
    // a failed frame is skipped
  }
}

function startFrames($) {
  if (!frameTimer && flights.length) frameTimer = $.clock.every(FRAME_MS, () => void frame($))
}

function stopFlights() {
  frameTimer?.cancel()
  frameTimer = undefined
  flights = []
  frames = 0
}

const paneUp = async ($, id) => (await $.ui.panes()).some((p) => p.id === id)
const paneIsUp = ($) => paneUp($, PANE)

// Take a new crew into the drawing: diff it against the last one, plan the layout and make the flights.
// The caller redraws and starts the frame timer.
// Both the live poll and the demo come through here, so they share one drawing path.
function ingest(next, now, viewMode) {
  const d = diffMessages(crew, next, now)
  crew = next
  shown = { crew: next, log: d.log, now, mode: viewMode }
  lastPlan = plan(next, { mode: viewMode, now })
  // The layout may have changed: a flight moves to its hop's new cells, and one whose hop is not drawn any more is dropped.
  flights = flights.map((f) => f.follow(lastPlan)).filter(Boolean)
  // One flight per hop and direction (d.flights is newest first), and at most MAX_FLIGHTS alive, the newest winning.
  const seen = new Set()
  const fresh = []
  for (const m of d.flights) {
    const path = flightPath(lastPlan, m)
    const id = path && path.id + '|' + m.dir
    if (path && !seen.has(id)) {
      seen.add(id)
      fresh.push(new Flight(path, m, theme))
    }
  }
  flights = [...fresh, ...flights].slice(0, MAX_FLIGHTS)
  scheduleRelays(flights, new Set(fresh)) // a relay waits for the flight before it
}

async function poll($) {
  try {
    // The engine's own record says whether the pane is open, so a close that skips the
    // ui.close hook (Escape, unload) still stops the timer. It runs before the busy guard,
    // so a hung read cannot keep a closed pane's timer alive.
    if (!(await paneIsUp($))) {
      stopPolling()
      return
    }
    const now = await $.clock.now()
    if (busy && now - busyAt < BUSY_MS) return
    busy = true
    busyAt = now
    const mine = ++seq
    try {
      const files = await readFiles($, cache, root)
      if (!timer) return // the pane closed during the read
      if (files) {
        ingest(buildCrew(files, now), now, mode)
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

async function startPolling($) {
  if (timer || !safeHome(root)) return
  crew = null // the first poll after opening fills the log and flies nothing
  timer = $.clock.every(POLL_MS, () => void poll($))
  void poll($)
}

function stopPolling() {
  timer?.cancel()
  timer = undefined
  demo?.cancel()
  demo = undefined
  stopBlinks()
  crew = null
  shown = null
  lastPlan = null
  stopFlights()
}

// Open the demo: the same ingest as the poll, fed by the script instead of the records. It reads nothing.
function playDemo($) {
  crew = null // the first view flies nothing
  demo = startDemo(
    $,
    (v) => {
      if (shown?.mode && shown.mode !== v.mode) stopFlights() // another layout: flights belong to the old one
      ingest(v.crew, v.now, v.mode)
      $.ui.invalidate('ui.render')
      startFrames($)
    },
    // An Escape close skips ui.close, so a closed pane clears the whole demo state here: flights and the drawing.
    async () => (await paneIsUp($)) || (stopPolling(), false),
  )
}

// A new mode redraws at once: flights belong to the old layout.
function applyMode($, next) {
  mode = next
  stopFlights()
  if (shown?.crew) {
    shown = { ...shown, mode }
    lastPlan = plan(shown.crew, { mode, now: shown.now })
  }
  $.ui.invalidate('ui.render')
}

// A new preset redraws at once: the live flights take its colours, and the next drawing paints the lanes in it.
function applyColours($, name) {
  colours = name
  theme = themeOf(name)
  flights = flights.map((f) => f.recolour(theme))
  $.ui.invalidate('ui.render')
}

// Enter on a preset: save it, apply it and close the picker. This is the mod's only write, and it writes the choice only.
async function choose($, name) {
  try {
    await $.store.set('colours', name) // a failed write leaves the picker open and the old preset in force
    applyColours($, name)
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

export function register(on) {
  // Activation gate: set once per session from FM_QUARTERDECK; every other hook checks it first.
  let active = false

  on('session.start', async ($, e, next) => {
    stopPolling()
    active = (await $.env.get('FM_QUARTERDECK')) === '1'
    if (!active) return next(e)
    root = ((await $.env.get('FM_QUARTERDECK_HOME')) ?? '').trim()
    mode = (await $.store.get('mode')) === 'cap' ? 'cap' : 'collapse'
    colours = presetName(await $.store.get('colours')) ?? DEFAULT_PRESET
    theme = themeOf(colours)
    blink = blinkName(await $.store.get('blink')) ?? DEFAULT_BLINK
    blinks = new Blinks(blinkMs(blink))
    await $.command.register({ name: 'quarterdeck', description: 'Open or close the quarterdeck', immediate: true })
    await $.command.register({ name: 'quarterdeck-demo', description: 'Open or close the quarterdeck demo (invented crew)', immediate: true })
    await $.command.register({ name: 'quarterdeck-settings', description: 'Pick the quarterdeck colours: /quarterdeck-settings [name]', immediate: true })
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
    await $.ui.open({ id: PANE, title: 'Quarterdeck', closeOnEscape: true, columns: COLUMNS })
    await startPolling($)
    return {}
  })

  on('command.run', { command: 'quarterdeck-demo' }, async ($, e, next) => {
    if (!active) return next(e)
    if (await paneIsUp($)) {
      const wasDemo = !!demo
      await $.ui.close({ id: PANE }) // the ui.close hook stops the demo or the live poll
      if (wasDemo) return {}
    }
    stopPolling()
    await $.ui.open({ id: PANE, title: 'Quarterdeck demo', closeOnEscape: true, columns: COLUMNS })
    playDemo($)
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
      return { text: 'quarterdeck: colours set to ' + PRESETS[name].label }
    }
    if (await paneUp($, SETTINGS_PANE)) {
      await $.ui.close({ id: SETTINGS_PANE })
      return {}
    }
    picked = colours
    await $.ui.open({ id: SETTINGS_PANE, title: 'Quarterdeck colours', focus: true, closeOnEscape: true, rows: PICKER_ROWS, columns: COLUMNS })
    return {}
  })

  // The ring moves onto a preset: the sample follows it.
  on('ui.focus', { requestId: SETTINGS_PANE }, async ($, e, next) => {
    // `element` is the key of the element taking the ring; the test harness hands a `$.ui.focus` call over as `key`.
    const el = e.element ?? e.key
    if (active && el?.startsWith(PRESET_KEY)) {
      const name = presetName(el.slice(PRESET_KEY.length))
      if (name && name !== picked) {
        picked = name
        $.ui.invalidate('ui.render')
      }
    }
    return next(e)
  })

  on('ui.close', async ($, e, next) => {
    if (!active || e.id !== PANE) return next(e)
    try {
      return await next(e)
    } finally {
      stopPolling()
    }
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (active && e.requestId === SETTINGS_PANE) {
      const cols = Math.max(MIN_COLS, Math.min(COLUMNS, e.props?.bodyColumns ?? COLUMNS))
      return settingsPane($.ui.resolve(e), { saved: colours, picked, cols, press: (name) => void choose($, name) })
    }
    if (!active || e.requestId !== PANE) return next(e)
    const ui = $.ui.resolve(e)
    const line = (text, dim) => ui.Text({ wrap: 'truncate-end', dimColor: dim, children: [text] })
    if (!demo && !root) return line(NO_HOME)
    if (!demo && !safeHome(root)) return line(BAD_HOME)
    if (!shown) return line(READING, true)
    if (!shown.crew) return line(shown.error)
    // Draw to the body width the host reports (50 when it fits), so no line depends on the host's cut.
    const cols = Math.max(MIN_COLS, Math.min(COLUMNS, e.props?.bodyColumns ?? COLUMNS))
    return quarterdeck(ui, { ...shown, paint, cols, theme, reversed: (id) => blinks.reversed(id, blinkNow) })
  })
}
