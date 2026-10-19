// quarterdeck poll: the two timers of the open pane and the start and stop of the live pane and the demo. The poll reads the data
// source at the refresh interval, the frame timer moves the flights. Both end with the pane (stopPolling).
import type { EngineInterface as Host } from 'claude-code'
import type { DataSource } from '../types.js'
import { buildCrew } from '../model/crew.js'
import { refreshMs } from '../model/refresh.js'
import { createCache, safeHome } from '../data/reader.js'
import { fileSource } from '../data/source.js'
import { MockDataSource } from '../data/mock.js'
import { TOUR } from '../data/scenario.js'
import { NO_READ } from '../view/text.js'
import { FRAME_MS, type Flight } from '../view/anim.js'
import { arrive, live } from './blinker.js'
import { ingest, paintKeys, stopFlights } from './flights.js'
import { paneIsUp } from './panes.js'
import { session } from './session.js'

const BUSY_MS = 10000 // a poll running longer than this is treated as hung
const DEMO_MS = 100 // the demo refresh: fixed, the Refresh setting is for the live pane
const PANE_CHECK_FRAMES = 12 // while a flight runs, ask whether the pane is still open about once a second

async function frame($: Host) {
  try {
    if (++session.frames % PANE_CHECK_FRAMES === 0 && !(await paneIsUp($))) {
      stopPolling()
      return
    }
    const touched = new Set<string>()
    const arrived: Flight['msg'][] = []
    for (const f of session.flights) {
      if (f.step()) arrived.push(f.msg)
      touched.add(f.key)
    }
    session.flights = session.flights.filter((f) => !f.gone)
    if (!session.flights.length) {
      session.frameTimer?.cancel()
      session.frameTimer = undefined
    }
    await paintKeys($, touched)
    // the pane closed during the paint (Escape skips the ui.close hook): no blink starts after the close
    if (!session.source || (arrived.length && !(await paneIsUp($)))) return stopPolling()
    for (const m of arrived) await arrive($, live, m.to, m.dir)
  } catch {
    // a failed frame is skipped
  }
}

function startFrames($: Host) {
  if (!session.frameTimer && session.flights.length) session.frameTimer = $.clock.every(FRAME_MS, () => void frame($))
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
    if (session.timer && session.pollMs !== session.intervalOf()) {
      session.timer.cancel()
      session.pollMs = session.intervalOf()
      session.timer = $.clock.every(session.pollMs, () => void poll($))
    }
    const now = await $.clock.now()
    if (session.busy && now - session.busyAt < BUSY_MS) return
    session.busy = true
    session.busyAt = now
    const mine = ++session.seq
    try {
      const files = await session.source!.read()
      if (!session.timer) return // the pane closed during the read
      if (files) {
        const viewMode = session.source!.mode ?? session.mode // a source may set the layout mode (the demo does)
        if (session.shown?.mode && session.shown.mode !== viewMode) stopFlights() // another layout: flights belong to the old one
        ingest(buildCrew(files, now), now, viewMode)
      } else if (!session.shown) {
        session.shown = { error: NO_READ } // keep polling: the home may appear later
      }
      $.ui.invalidate('ui.render')
      startFrames($)
    } finally {
      if (session.seq === mine) session.busy = false
    }
  } catch {
    // keep the last known crew; the next tick tries again
  }
}

// The session working directory is a firstmate home when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. A second
// mate home counts too and shows its own records. Read at each open of the live pane, because `/cd` may move the session.
// Sets `dir` and returns the home, or '' when the directory is not one.
export async function findHome($: Host) {
  session.dir = ''
  try {
    session.dir = (await $.session.cwd()) || ''
    if (safeHome(session.dir) && (await $.fs.exists(session.dir + '/bin/fm-session-start.sh')) && (await $.fs.exists(session.dir + '/AGENTS.md'))) return session.dir
  } catch {
    // no working directory or an unreadable one: no home
  }
  return ''
}

// Start the pane on a data source: read at once, then every `interval()` ms.
async function startPane($: Host, src: DataSource, interval: () => number) {
  if (session.timer) return
  session.crew = null // the first poll after opening fills the log and flies nothing
  session.source = src
  session.intervalOf = interval
  session.pollMs = interval()
  session.timer = $.clock.every(session.pollMs, () => void poll($))
  void poll($)
}

// The live pane: the files of the firstmate home, at the refresh the settings give.
export async function startPolling($: Host) {
  if (!safeHome(session.root)) return
  if (session.root !== session.cachedRoot) {
    session.cache = createCache() // the last good texts and the route list belong to one home
    session.cachedRoot = session.root
  }
  await startPane($, fileSource($, session.root, session.cache), () => refreshMs(session.saved.refresh))
}

export function stopPolling() {
  session.timer?.cancel()
  session.timer = undefined
  session.source = null
  session.demo = false
  live.stop()
  session.crew = null
  session.shown = null
  session.lastPlan = null
  stopFlights()
}

// Open the demo: the same pane, fed by a mock data source that plays the tour as raw records, at a fixed fast refresh.
export async function playDemo($: Host) {
  session.demo = true
  await startPane($, new MockDataSource(TOUR, () => $.clock.now()), () => DEMO_MS)
}
