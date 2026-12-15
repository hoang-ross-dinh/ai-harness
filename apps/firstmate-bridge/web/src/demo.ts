// The demo crew: an invented crew that plays a short scenario against the clock, so the captain can see every mark, flight and
// blink with no record behind it. It writes raw records in the formats the crew model reads and runs the same `buildCrew` as the
// live page, so the demo and the live view cannot drift apart. Nothing here reads a file, a network or a clock:
// the caller gives the time. Every name and text is invented.
import { buildCrew } from '../../server/crew/model'
import type { Crew, CrewInput, HomeRecords } from '../../server/crew/types'

type Event =
  | { t: number; to: string; text: string } // an instruction to `to` from its parent
  | { t: number; id: string; state: 'working' | 'idle' | 'waiting' | 'resolved'; text: string } // a status line of `id`
  | { t: number; id: string; busy: boolean }
  | { t: number; id: string; window: boolean } // the window of `id` is gone, or back
  | { t: number; deck: string; minutes: number } // what the deck sent and received so far reads `minutes` older: a quiet deck

const down = (t: number, to: string, text: string): Event => ({ t, to, text })
const report = (t: number, id: string, state: 'working' | 'idle' | 'waiting' | 'resolved', text: string): Event => ({ t, id, state, text })
const busy = (t: number, id: string, on: boolean): Event => ({ t, id, busy: on })

// Second mate -> workers, in dispatch order.
export const DECKS: Record<string, string[]> = {
  'alpha-mate': ['alpha-worker-1', 'alpha-worker-2', 'alpha-worker-3', 'alpha-worker-4'],
  'beta-mate': ['beta-worker-1', 'beta-worker-2'],
  'gamma-mate': ['gamma-worker-1', 'gamma-worker-2'],
}
export const DEMO_SECONDS = 64 // after this the records stay as they are

// Events are at least 1 s apart where their order matters, because records carry whole seconds like real ones.
export const EVENTS: Event[] = [
  // 0-14 s: every agent stands by, then an instruction goes to each second mate and down to its workers
  ...Object.entries(DECKS).flatMap(([mate, ws]) => [mate, ...ws].map((id) => report(0, id, 'idle', 'standing by'))),
  down(1, 'alpha-mate', 'backoff option A'),
  down(2, 'beta-mate', 'backoff option A'),
  down(3, 'gamma-mate', 'backoff option A'),
  report(4, 'alpha-mate', 'working', 'relaying option A'),
  report(5, 'beta-mate', 'working', 'relaying option A'),
  report(6, 'gamma-mate', 'working', 'relaying option A'),
  down(7, 'alpha-worker-1', 'try option A'),
  down(8, 'beta-worker-1', 'try option A'),
  down(9, 'gamma-worker-1', 'try option A'),
  down(10, 'alpha-worker-2', 'try option A'),
  down(11, 'beta-worker-2', 'try option A'),
  down(12, 'gamma-worker-2', 'try option A'),
  down(13, 'alpha-worker-3', 'try option A'),
  down(14, 'alpha-worker-4', 'try option A'),
  // 15-24 s: the workers get busy and report up
  ...['alpha-worker-1', 'alpha-worker-2', 'alpha-worker-3', 'beta-worker-1', 'beta-worker-2', 'gamma-worker-1', 'gamma-worker-2'].map((id) => busy(15, id, true)),
  report(16, 'alpha-worker-1', 'working', 'testing option A'),
  report(17, 'beta-worker-1', 'working', 'testing option A'),
  report(18, 'gamma-worker-1', 'working', 'testing option A'),
  report(19, 'alpha-worker-2', 'working', 'testing option A'),
  report(20, 'alpha-worker-1', 'idle', 'option A passes'),
  busy(20, 'alpha-worker-1', false),
  report(21, 'beta-worker-1', 'idle', 'option A passes'),
  busy(21, 'beta-worker-1', false),
  report(22, 'gamma-worker-1', 'idle', 'option A passes'),
  report(23, 'gamma-worker-2', 'idle', 'option A passes'),
  report(24, 'gamma-mate', 'idle', 'option A done'),
  busy(24, 'gamma-worker-1', false),
  busy(24, 'gamma-worker-2', false),
  // 25-35 s: a worker asks, its second mate asks the captain, the captain answers, and both resume
  report(25, 'alpha-worker-3', 'waiting', 'need a decision'),
  report(26, 'alpha-mate', 'waiting', 'option B or C?'),
  report(27, 'beta-worker-2', 'working', 'option A passes'),
  report(28, 'beta-mate', 'idle', 'option A done'),
  { t: 30, deck: 'gamma-mate', minutes: 12 }, // gamma-mate has been quiet for 12 minutes from here on
  down(32, 'alpha-mate', 'choose option B'),
  report(33, 'alpha-mate', 'resolved', 'relaying option B'),
  down(34, 'alpha-worker-3', 'go with option B'),
  report(35, 'alpha-worker-3', 'resolved', 'option B running'),
  // 36-48 s: a worker stops and restarts
  { t: 37, id: 'beta-worker-2', window: false },
  report(41, 'beta-mate', 'working', 'restarting a worker'),
  down(42, 'beta-worker-2', 'restart please'),
  { t: 43, id: 'beta-worker-2', window: true },
  busy(43, 'beta-worker-2', true),
  report(44, 'beta-worker-2', 'working', 'restarted'),
  report(45, 'alpha-worker-4', 'waiting', 'pick a name'),
  down(47, 'alpha-mate', 'keep going'),
  report(48, 'alpha-worker-2', 'working', 'half done'),
  // 49-64 s: the question is answered, and a message reopens the quiet deck
  report(51, 'beta-worker-2', 'idle', 'option B passes'),
  busy(51, 'beta-worker-2', false),
  report(53, 'alpha-worker-4', 'resolved', 'name picked'),
  report(54, 'alpha-mate', 'idle', 'wrapped up'),
  report(55, 'alpha-worker-4', 'idle', 'name done'),
  down(56, 'alpha-mate', 'thanks, all done'),
  down(58, 'gamma-mate', 'all hands check'),
]

// The status word of the log for each scenario state. `waiting` opens a question and `resolved` answers it.
const WORD = { working: 'working', idle: 'done', waiting: 'needs-decision', resolved: 'resolved' } as const
const KEY = 'q1'
const iso = (sec: number) => new Date(sec * 1000).toISOString().replace('.000Z', 'Z')
const pad = (n: number) => String(n).padStart(3, '0')
const emptyHome = (): HomeRecords => ({ meta: {}, status: {}, busy: {}, attention: {}, inbox: {} })

// The raw records `elapsedMs` after the start `baseMs`.
export function demoRecords(baseMs: number, elapsedMs: number): CrewInput {
  const base = Math.floor(baseMs / 1000)
  const parent: Record<string, string> = {}
  for (const [mate, ws] of Object.entries(DECKS)) {
    parent[mate] = 'firstmate'
    for (const w of ws) parent[w] = mate
  }
  const deckOf = (id: string) => (DECKS[id] ? id : parent[id])
  const events = EVENTS.filter((e) => e.t * 1000 <= elapsedMs)
  const ages = events.filter((e): e is Extract<Event, { deck: string }> => 'deck' in e)
  // What the deck wrote or received at second `t` reads older by the ages that came after it.
  const at = (id: string, t: number) => base + t - 60 * ages.filter((a) => a.deck === deckOf(id) && a.t > t).reduce((n, a) => n + a.minutes, 0)
  const homes: Record<string, HomeRecords> = { firstmate: emptyHome() }
  for (const mate of Object.keys(DECKS)) homes[mate] = emptyHome()
  const homeOf = (id: string) => homes[parent[id]!]!
  let i = 0
  for (const id of Object.keys(parent)) {
    homeOf(id).meta[id] = `window=sess:fm-${id}\nkind=${DECKS[id] ? 'secondmate' : 'ship'}\nbusy_gen=g1\nspawn_gen=s${base - 3600 + i}.1.${i}\n`
    homeOf(id).status[id] = ''
    homeOf(id).busy[id] = ''
    homeOf(id).inbox[id] = {}
    i++
  }
  const windows = new Set(Object.keys(parent).map((id) => `sess:fm-${id}`))
  const seq: Record<string, number> = {}
  for (const e of events) {
    if ('deck' in e) continue
    if ('state' in e) homeOf(e.id).status[e.id] += `${WORD[e.state]}${e.state === 'working' || e.state === 'idle' ? '' : ` [key=${KEY}]`} [at=${at(e.id, e.t)}]: ${e.text}\n`
    else if ('to' in e) {
      const inbox = homeOf(e.to).inbox[e.to]!
      inbox[`${pad(Object.keys(inbox).length + 1)}.msg`] = `schema=fm-task-inbox.v1\nat=${iso(at(e.to, e.t))}\n--\n${e.text}\n`
    } else if ('busy' in e) {
      seq[e.id] = (seq[e.id] ?? 0) + 1
      homeOf(e.id).busy[e.id] = `v1 gen=g1 seq=${seq[e.id]} state=${e.busy ? 'busy' : 'idle'} source=demo event=${e.busy ? 'prompt' : 'stop'} ts=${base + e.t}\n`
    } else windows[e.window ? 'add' : 'delete'](`sess:fm-${e.id}`)
  }
  const secondmates = Object.keys(DECKS).map((id) => `- ${id} - Owns ${id.split('-')[0]}. (home: demo/${id}; scope: demo; projects: none; added 2026-01-01)\n`).join('')
  return { secondmates, windows: [...windows], homes }
}

// The demo crew at `nowMs`, for a demo that started at `baseMs`. `now` and `base` come from the caller, so a test fixes them.
export const demoCrew = (baseMs: number, nowMs: number): Crew => buildCrew(demoRecords(baseMs, Math.max(0, nowMs - baseMs)), nowMs)
