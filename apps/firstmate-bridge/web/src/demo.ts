// The demo crew: an invented crew that plays a short scenario against the clock, so the captain can see every mark, flight and
// blink with no record behind it. It writes raw records in the formats the crew model reads and runs the same `buildCrew` as the
// live page, so the demo and the live view cannot drift apart. Nothing here reads a file, a network or a clock:
// the caller gives the time. Every name and text is invented.
// One deck, mate-remote, plays a remote deck: its records come as a mirror would give them, and its link is lost for a while.
import { buildCrew } from '../../server/crew/model'
import type { Crew, CrewInput, HomeRecords, RemoteRecords } from '../../server/crew/types'

type Event =
  | { t: number; to: string; text: string } // an instruction to `to` from its parent
  | { t: number; id: string; state: 'working' | 'idle' | 'waiting' | 'resolved'; text: string } // a status line of `id`
  | { t: number; id: string; busy: boolean }
  | { t: number; id: string; window: boolean } // the window of `id` is gone, or back
  | { t: number; deck: string; minutes: number } // what the deck sent and received so far reads `minutes` older: a quiet deck
  | { t: number; link: string; lost: string | null } // the link to the remote deck `link` is lost for the reason `lost`, or live again

const down = (t: number, to: string, text: string): Event => ({ t, to, text })
const report = (t: number, id: string, state: 'working' | 'idle' | 'waiting' | 'resolved', text: string): Event => ({ t, id, state, text })
const busy = (t: number, id: string, on: boolean): Event => ({ t, id, busy: on })

// Second mate -> workers, in dispatch order.
export const DECKS: Record<string, string[]> = {
  'mate-data': ['worker-1', 'worker-2', 'worker-3', 'worker-4', 'worker-5'],
  'mate-web': ['worker-6', 'worker-7', 'worker-8'],
  'mate-docs': ['worker-9', 'worker-10', 'worker-11'],
  'mate-remote': ['worker-12', 'worker-13'],
}
// The decks that run on another host. The page reads them from a mirror, so a lost link can leave them as they were.
export const REMOTE_DECKS = ['mate-remote']
// The link of a remote deck is lost at the first time and live again at the second.
export const LINK_LOST_AT = 30
export const LINK_BACK_AT = 45
// The page opens with this deck folded to its stats line and the others open, so one screen shows both cases.
export const COLLAPSED_BY_DEFAULT = ['mate-data']
export const DEMO_SECONDS = 64 // after this the records stay as they are
const ALL = Object.entries(DECKS).flatMap(([mate, ws]) => [mate, ...ws])

// Events are at least 1 s apart where their order matters, because records carry whole seconds like real ones.
// The texts read like a mate's own words, because the page shows them as the activity line of a row.
// The scenario ends with every state on screen: working, waiting (a mate and a worker), stopped, finished and idle.
export const EVENTS: Event[] = [
  // 0-17 s: every agent stands by, then an instruction goes to each second mate and down to its workers
  ...ALL.map((id) => report(0, id, 'idle', 'standing by')),
  down(1, 'mate-data', 'split the settings store in two: one part for colours and one for timing, with tests for both'),
  down(2, 'mate-web', 'build the settings drawer with the colour preset list and the segmented controls'),
  down(3, 'mate-docs', 'write the setup section of the README with the service unit text and the one-time command'),
  down(3, 'mate-remote', 'run the nightly sync checks on the remote box and report each result'),
  report(4, 'mate-data', 'working', 'relaying the settings store split to five workers'),
  report(5, 'mate-web', 'working', 'handing the drawer work to three workers'),
  report(6, 'mate-docs', 'working', 'drafting the README outline and sharing it with two workers'),
  report(6, 'mate-remote', 'working', 'handing the sync checks to two workers'),
  down(7, 'worker-1', 'extract the colour part of the settings store'),
  down(8, 'worker-2', 'extract the timing part of the settings store'),
  down(9, 'worker-3', 'write tests for both parts of the settings store'),
  down(10, 'worker-4', 'check that the old settings still load after the split'),
  down(11, 'worker-5', 'update the migration notes for the settings store'),
  down(12, 'worker-6', 'build the colour preset list for the drawer'),
  down(13, 'worker-7', 'build the segmented controls for the drawer'),
  down(14, 'worker-8', 'check the drawer layout at 375 px wide'),
  down(15, 'worker-9', 'draft the README section for the service unit text'),
  down(16, 'worker-10', 'draft the one-time setup command for the README'),
  down(17, 'worker-11', 'proofread the README outline'),
  down(17, 'worker-12', 'run the nightly sync on the remote box'),
  down(17, 'worker-13', 'compare the record counts of the remote and the local copy'),
  // 18-30 s: the workers get busy and report up, three finish their part
  ...Object.values(DECKS).flat().map((id) => busy(18, id, true)),
  report(19, 'worker-1', 'working', 'splitting the settings store in two, with tests for both'),
  report(20, 'worker-2', 'working', 'moving the refresh timing into its own module'),
  report(21, 'worker-3', 'working', 'writing the tests for the colour part'),
  report(22, 'worker-6', 'working', 'comparing the two drawer layouts for the preset list'),
  report(23, 'worker-7', 'working', 'wiring the segmented controls to the saved settings'),
  report(24, 'worker-8', 'working', 'running the layout checks at 375 px wide'),
  report(25, 'worker-9', 'working', 'drafting the README section for the service unit text'),
  report(25, 'worker-12', 'working', 'running the nightly sync on the remote box'),
  report(26, 'worker-13', 'working', 'comparing the record counts of the remote and the local copy'),
  report(26, 'worker-4', 'idle', 'the old settings load fine after the split'),
  busy(26, 'worker-4', false),
  report(27, 'worker-5', 'idle', 'the migration notes are up to date'),
  busy(27, 'worker-5', false),
  report(28, 'worker-11', 'idle', 'the outline reads well, no change needed'),
  busy(28, 'worker-11', false),
  report(29, 'worker-10', 'waiting', 'need a decision on the name of the setup command'),
  report(30, 'mate-docs', 'waiting', 'which name should the setup command have?'),
  { t: 31, deck: 'mate-docs', minutes: 12 }, // mate-docs has been quiet for 12 minutes from here on
  // 30-45 s: the link to mate-remote drops, so its rows keep their last state and show dim, and then it comes back
  { t: LINK_LOST_AT, link: 'mate-remote', lost: 'box unreachable' },
  { t: LINK_BACK_AT, link: 'mate-remote', lost: null },
  // 32-40 s: a worker asks, its second mate asks the captain, the captain answers, and both resume
  report(32, 'worker-3', 'waiting', 'need a decision on the name of the test file'),
  report(33, 'mate-data', 'waiting', 'worker-3 asks which name the test file should have'),
  down(35, 'mate-data', 'name the test file settings-colour'),
  report(36, 'mate-data', 'resolved', 'relaying the file name to worker-3'),
  down(37, 'worker-3', 'name the test file settings-colour'),
  report(38, 'worker-3', 'resolved', 'writing the tests in settings-colour'),
  // 41-52 s: a worker stops and restarts, a second one stops for good, a third one finishes
  { t: 41, id: 'worker-7', window: false },
  report(42, 'mate-web', 'working', 'restarting worker-7'),
  down(43, 'worker-7', 'restart please'),
  { t: 44, id: 'worker-7', window: true },
  report(45, 'worker-7', 'working', 'restarted, running the segmented control checks again'),
  report(46, 'worker-8', 'working', 'window closed while running the layout checks'),
  { t: 46, id: 'worker-8', window: false },
  { t: 50, id: 'worker-5', window: false }, // its last line is `done`, so it reads finished and not stopped
  report(48, 'worker-13', 'idle', 'the record counts match after the resync'),
  busy(48, 'worker-13', false),
  // 53-64 s: more progress, and a message reopens the quiet deck
  report(53, 'worker-2', 'working', 'half done: the timing module is out, the wiring is next'),
  report(55, 'worker-6', 'working', 'building the colour preset list for the drawer'),
  down(56, 'mate-data', 'thanks, keep going'),
  down(58, 'mate-docs', 'all hands check'),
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
  const remote = (id: string) => REMOTE_DECKS.includes(deckOf(id)!)
  // The window of a remote mate is `remote:<id>` in the main home, and its workers have windows on the remote host.
  const windowOf = (id: string) => (!remote(id) ? `sess:fm-${id}` : DECKS[id] ? `remote:${id}` : `fm-remote:${id}`)
  const events = EVENTS.filter((e) => e.t * 1000 <= elapsedMs)
  const ages = events.filter((e): e is Extract<Event, { deck: string }> => 'deck' in e)
  // What the deck wrote or received at second `t` reads older by the ages that came after it.
  const at = (id: string, t: number) => base + t - 60 * ages.filter((a) => a.deck === deckOf(id) && a.t > t).reduce((n, a) => n + a.minutes, 0)
  const homes: Record<string, HomeRecords> = { firstmate: emptyHome() }
  for (const mate of Object.keys(DECKS)) homes[mate] = emptyHome()
  const homeOf = (id: string) => homes[parent[id]!]!
  let i = 0
  for (const id of Object.keys(parent)) {
    homeOf(id).meta[id] = `window=${windowOf(id)}\nkind=${DECKS[id] ? 'secondmate' : 'ship'}\nbusy_gen=g1\nspawn_gen=s${base - 3600 + i}.1.${i}\n`
    homeOf(id).status[id] = ''
    homeOf(id).busy[id] = ''
    homeOf(id).inbox[id] = {}
    i++
  }
  const windows = new Set(Object.keys(parent).filter((id) => !remote(id)).map(windowOf))
  const seq: Record<string, number> = {}
  for (const e of events) {
    if ('deck' in e || 'link' in e) continue
    if ('state' in e) homeOf(e.id).status[e.id] += `${WORD[e.state]}${e.state === 'working' || e.state === 'idle' ? '' : ` [key=${KEY}]`} [at=${at(e.id, e.t)}]: ${e.text}\n`
    else if ('to' in e) {
      const inbox = homeOf(e.to).inbox[e.to]!
      inbox[`${pad(Object.keys(inbox).length + 1)}.msg`] = `schema=fm-task-inbox.v1\nat=${iso(at(e.to, e.t))}\n--\n${e.text}\n`
    } else if ('busy' in e) {
      seq[e.id] = (seq[e.id] ?? 0) + 1
      homeOf(e.id).busy[e.id] = `v1 gen=g1 seq=${seq[e.id]} state=${e.busy ? 'busy' : 'idle'} source=demo event=${e.busy ? 'prompt' : 'stop'} ts=${base + e.t}\n`
    } else windows[e.window ? 'add' : 'delete'](windowOf(e.id))
  }
  // The mirror of each remote deck. Its records are the ones above. The link is live, with the time of now, as a producer that is
  // heard from keeps it, until the last link event says it is lost. A mirror lists the live windows of the remote host.
  const mirrors: Record<string, RemoteRecords> = {}
  for (const id of REMOTE_DECKS) {
    const last = events.filter((e): e is Extract<Event, { link: string }> => 'link' in e && e.link === id).at(-1)
    mirrors[id] = {
      windows: DECKS[id]!.map(windowOf),
      link: last?.lost ? `lost ${base + last.t} ${last.lost}\n` : `live ${Math.floor((baseMs + elapsedMs) / 1000)}\n`,
    }
  }
  const secondmates = Object.keys(DECKS)
    .map((id) => `- ${id} - Owns ${id}. (${REMOTE_DECKS.includes(id) ? `host: example-box; root: /srv/fm; home: /srv/fm/homes/${id}` : `home: demo/${id}`}; scope: demo; projects: none; added 2026-01-01)\n`)
    .join('')
  return { secondmates, windows: [...windows], homes, remote: mirrors }
}

// The demo crew at `nowMs`, for a demo that started at `baseMs`. `now` and `base` come from the caller, so a test fixes them.
export const demoCrew = (baseMs: number, nowMs: number): Crew => buildCrew(demoRecords(baseMs, Math.max(0, nowMs - baseMs)), nowMs)
