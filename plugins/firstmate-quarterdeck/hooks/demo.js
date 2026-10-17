// quarterdeck demo: a scripted, invented crew for /quarterdeck-demo. Pure data and a small timeline player.
// It returns the shape buildCrew returns, so the live drawing path (diffMessages, plan, flights, log) runs unchanged.
// It reads no record and touches no store. Every name and text here is synthetic.
import { ageText, deckLastAt, firstmateOf, shortName } from './feed.js'

export const LOOP_MS = 60000 // one pass of the script
export const TICK_MS = 500 // the demo refresh: faster than the live 2 s poll, so flights on one path can follow each other
const MIN = 60000

const ROSTER = {
  'alpha-mate': ['alpha-worker-1', 'alpha-worker-2', 'alpha-worker-3', 'alpha-worker-4'], // 4 workers: cap mode shows 2 and `+2 more`
  'beta-mate': ['beta-worker-1', 'beta-worker-2'],
  'gamma-mate': ['gamma-worker-1', 'gamma-worker-2'],
}
export const PARENT = { ...Object.fromEntries(Object.keys(ROSTER).map((m) => [m, 'firstmate'])) }
for (const [mate, ws] of Object.entries(ROSTER)) for (const w of ws) PARENT[w] = mate

// gamma-mate goes quiet: what it sent or received before second 30 ages 12 min between second 30 and second 34
// (10 min of quiet compressed to 4 s). A message after second 30 is not aged, so it opens the deck as in the live pane.
export const QUIET = { deck: 'gamma-mate', from: 30, to: 34, minutes: 12 }

// Events by second, in time order. `from`/`to`/`text`: one message (a report also sets the sender's last text and `state`).
// `id`/`state`/`text`: a station changes state. `mode`: the layout mode. A relay (a mate that passes a message on to its worker or up to the firstmate) has the same second as the message it passes on,
// so both are ingested in one refresh and the relay walks on from the junction without a pause. The same flight path and direction on one
// path need a gap of 0.8 s, so each refresh makes one flight per path.
const msg = (t, from, to, text, state) => ({ t, from, to, text, state })
const set = (t, id, state, text) => ({ t, id, state, text })
export const SCRIPT = [
  // 0-14 s: one instruction to every second mate, each relays to its workers, workers report up
  msg(0.5, 'firstmate', 'alpha-mate', 'backoff option A'),
  msg(1.5, 'firstmate', 'beta-mate', 'backoff option A'),
  msg(2.5, 'firstmate', 'gamma-mate', 'backoff option A'),
  set(3.2, 'alpha-mate', 'working', 'relaying option A'),
  set(3.6, 'beta-mate', 'working', 'relaying option A'),
  set(3.9, 'gamma-mate', 'working', 'relaying option A'),
  msg(4.0, 'alpha-mate', 'alpha-worker-1', 'try option A'),
  msg(4.2, 'beta-mate', 'beta-worker-1', 'try option A'),
  msg(4.4, 'gamma-mate', 'gamma-worker-1', 'try option A'),
  msg(4.8, 'alpha-mate', 'alpha-worker-2', 'try option A'),
  msg(5.0, 'beta-mate', 'beta-worker-2', 'try option A'),
  set(5.0, 'alpha-worker-1', 'working', 'testing option A'),
  msg(5.2, 'gamma-mate', 'gamma-worker-2', 'try option A'),
  set(5.4, 'beta-worker-1', 'working', 'testing option A'),
  msg(5.6, 'alpha-mate', 'alpha-worker-3', 'try option A'),
  set(5.8, 'gamma-worker-1', 'working', 'testing option A'),
  set(6.0, 'alpha-worker-2', 'working', 'testing option A'),
  set(6.2, 'beta-worker-2', 'working', 'testing option A'),
  msg(6.4, 'alpha-mate', 'alpha-worker-4', 'try option A'),
  set(6.4, 'gamma-worker-2', 'working', 'testing option A'),
  set(6.8, 'alpha-worker-3', 'working', 'testing option A'),
  msg(8.0, 'alpha-worker-1', 'alpha-mate', 'option A passes', 'idle'),
  msg(8.8, 'alpha-worker-2', 'alpha-mate', 'option A is slow', 'working'),
  msg(9.4, 'beta-worker-1', 'beta-mate', 'option A passes', 'idle'),
  msg(10.0, 'gamma-worker-1', 'gamma-mate', 'option A passes', 'idle'),
  msg(10.8, 'gamma-worker-2', 'gamma-mate', 'option A passes', 'idle'),
  msg(10.8, 'gamma-mate', 'firstmate', 'option A done', 'idle'),
  msg(13.0, 'alpha-worker-3', 'alpha-mate', 'need a decision', 'waiting'),
  msg(13.0, 'alpha-mate', 'firstmate', 'option B or C?', 'waiting'),
  // 14-30 s: states cycle: waiting, working again, stopped, restarted, idle
  msg(15.2, 'beta-worker-2', 'beta-mate', 'option A passes', 'idle'),
  msg(15.2, 'beta-mate', 'firstmate', 'option A done', 'idle'),
  msg(17.5, 'firstmate', 'alpha-mate', 'choose option B'),
  msg(17.5, 'alpha-mate', 'alpha-worker-3', 'go with option B'),
  set(18.2, 'alpha-mate', 'working', 'relaying option B'),
  set(19.4, 'alpha-worker-3', 'working', 'option B running'),
  set(21.0, 'beta-worker-2', 'stopped', 'window closed'),
  set(23.6, 'beta-mate', 'working', 'restarting a worker'),
  msg(24.0, 'beta-mate', 'beta-worker-2', 'restart please'),
  set(25.2, 'beta-worker-2', 'working', 'restarted'),
  set(27.0, 'beta-worker-2', 'idle', 'option B passes'),
  set(27.6, 'beta-mate', 'idle', 'all quiet'),
  // 30-34 s: gamma-mate ages 12 min (see QUIET) and its deck collapses; 34-40 s: the other decks stay busy
  msg(36.0, 'firstmate', 'alpha-mate', 'status check'),
  msg(36.0, 'alpha-mate', 'alpha-worker-2', 'status?'),
  msg(37.6, 'alpha-worker-2', 'alpha-mate', 'on track', 'working'),
  msg(37.6, 'alpha-mate', 'firstmate', 'on track', 'working'),
  // 40-52 s: cap mode, 2 workers per deck and `+N more`
  { t: 40, mode: 'cap' },
  set(41.0, 'alpha-worker-4', 'waiting', 'need a decision'),
  msg(42.0, 'firstmate', 'beta-mate', 'cap check'),
  msg(42.0, 'beta-mate', 'beta-worker-1', 'cap check'),
  msg(44.0, 'beta-worker-1', 'beta-mate', 'cap ok', 'idle'),
  msg(45.0, 'alpha-worker-2', 'alpha-mate', 'half done', 'working'),
  msg(47.0, 'alpha-mate', 'alpha-worker-2', 'keep going'),
  msg(49.0, 'alpha-worker-2', 'alpha-mate', 'nearly done', 'working'),
  set(50.0, 'alpha-worker-4', 'idle', 'decision made'),
  // 52-60 s: back to collapse mode, gamma-mate collapses again
  { t: 52, mode: 'collapse' },
  msg(54.0, 'alpha-mate', 'firstmate', 'wrapped up', 'idle'),
  msg(56.0, 'firstmate', 'alpha-mate', 'thanks, all done'),
  msg(57.0, 'firstmate', 'gamma-mate', 'all hands check'), // a flight into the quiet deck opens it
]

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const station = (id, kind) => ({ id, kind, name: shortName(id), state: 'idle', open: false, age: '', last: '', at: null })

// The crew, log source and mode the script gives at `now`, for a demo that began at `base`.
// Returns { crew, mode, now }: crew has the shape buildCrew returns. The script loops, and the messages of the
// pass before stay in the log (so the log does not empty at the loop), without flying again.
export function demoView(base, now) {
  const elapsed = Math.max(0, now - base)
  const cycle = Math.floor(elapsed / LOOP_MS)
  const t = elapsed % LOOP_MS
  const st = {}
  for (const id of Object.keys(PARENT)) st[id] = station(id, ROSTER[id] ? 'secondmate' : 'ship')
  const messages = []
  let mode = 'collapse'
  for (const c of cycle ? [cycle - 1, cycle] : [cycle]) {
    SCRIPT.forEach((e, i) => {
      const at = base + c * LOOP_MS + e.t * 1000
      if (c === cycle && at > now) return
      if (e.from) messages.push({ id: `demo/${c}/${i}`, at, from: e.from, to: e.to, dir: PARENT[e.to] === e.from ? 'down' : 'up', text: e.text })
      if (c !== cycle) return
      const s = st[e.from ?? e.id]
      if (e.mode) mode = e.mode
      else if (s && (e.id || PARENT[e.from] === e.to)) Object.assign(s, { state: e.state ?? s.state, last: e.text, at })
    })
  }
  messages.sort((a, b) => b.at - a.at)
  const pass = base + cycle * LOOP_MS
  const shift = (deck, sentAt) => (deck === QUIET.deck && sentAt < pass + QUIET.from * 1000 ? QUIET.minutes * MIN * clamp01((t - QUIET.from * 1000) / ((QUIET.to - QUIET.from) * 1000)) : 0)
  const fin = (s, deck) => ({ ...s, open: s.state === 'waiting', age: s.at == null ? '' : ageText(now - s.at + shift(deck, s.at)) })
  const decks = Object.entries(ROSTER).map(([mate, ws]) => {
    const d = { mate: fin(st[mate], mate), workers: ws.map((w) => fin(st[w], mate)) }
    const newest = deckLastAt(d, messages)
    // Before the first message a deck counts as recent, not quiet: all 3 decks are open at second 0.
    return { ...d, lastAt: newest == null ? base : newest - shift(mate, newest) }
  })
  const firstmate = firstmateOf(messages, now)
  return { crew: { firstmate, decks, messages }, mode, now }
}

// The timeline player: calls apply({ crew, mode, now }) at once and then every TICK_MS on the plugin clock.
// Returns a handle at once, so the caller can cancel at any time, even before the first apply. `isUp` says whether
// the pane is still open: a refresh that finds it closed cancels the demo (an Escape close skips ui.close).
export function startDemo($, apply, isUp = async () => true) {
  let timer
  let stopped = false
  const handle = { cancel: () => ((stopped = true), timer?.cancel()) }
  $.clock.now().then((base) => {
    if (stopped) return
    const step = async () => {
      const now = await $.clock.now()
      if (stopped) return
      if (!(await isUp())) return handle.cancel()
      if (!stopped) apply(demoView(base, now))
    }
    timer = $.clock.every(TICK_MS, () => void step().catch(() => {}))
    void step().catch(() => {}) // a failed apply never leaves the timer without its handle
  }, () => {})
  return handle
}
