// quarterdeck mock data source: plays a scenario (data/scenario.ts) as raw firstmate records, in the formats the feed parses:
// meta lines, status lines `<state> [key=..] [at=<epoch>]: text`, inbox files `schema=fm-task-inbox.v1 / at= / -- / body`
// and busy-state lines. It returns raw texts, never crew objects, so buildCrew runs on them as it runs on the live files.
// All `at=` values are whole seconds, like real records. No `$`, no timers, no I/O: `now` is a function the caller gives.
import type { DataSource, HomeRecords, Mode, RawRecords, Scenario } from '../types.js'

const MATE_HOME = '/mock'
const SECONDMATES = (decks: Scenario['decks']) => Object.keys(decks).map((id) => `- ${id} - Owns ${id.split('-')[0]}. (home: ${MATE_HOME}/${id}; scope: demo; projects: none; added 2026-01-01)\n`).join('')

// status word of the log for each scenario state; `waiting` opens a question, `resolved` answers it
const WORD: Record<string, string> = { working: 'working', idle: 'done', waiting: 'needs-decision', resolved: 'resolved' }
const KEY = 'q1'
const iso = (sec: number) => new Date(sec * 1000).toISOString().replace('.000Z', 'Z')
const pad = (n: number) => String(n).padStart(3, '0')

// The records of `scenario` `elapsedMs` after its start `baseMs`. Returns { files, mode }.
export function play(scenario: Scenario, baseMs: number, elapsedMs: number): { files: RawRecords; mode: Mode } {
  const base = Math.floor(baseMs / 1000)
  const parent: Record<string, string> = {}
  for (const [mate, ws] of Object.entries(scenario.decks)) {
    parent[mate] = 'firstmate'
    for (const w of ws) parent[w] = mate
  }
  const deckOf = (id: string) => (scenario.decks[id] ? id : parent[id])
  const events = scenario.events.filter((e) => e.t * 1000 <= elapsedMs)
  const ages = events.filter((e) => e.deck)
  // what `deckOf(id)` wrote or received at second `t` reads as older by the ages that came after it
  const at = (id: string, t: number) => base + t - 60 * ages.filter((a) => a.deck === deckOf(id) && a.t > t).reduce((n, a) => n + a.minutes!, 0)
  const out: Record<string, HomeRecords> = { firstmate: { meta: {}, status: {}, busy: {}, attention: {}, inbox: {} } }
  for (const mate of Object.keys(scenario.decks)) out[mate] = { meta: {}, status: {}, busy: {}, attention: {}, inbox: {} }
  const homeOf = (id: string) => out[parent[id]!]!
  let i = 0
  for (const id of Object.keys(parent)) {
    const kind = scenario.decks[id] ? 'secondmate' : 'ship'
    homeOf(id).meta[id] = `window=sess:fm-${id}\nkind=${kind}\nbusy_gen=g1\nspawn_gen=s${base - 3600 + i}.1.${i}\n`
    homeOf(id).status[id] = ''
    homeOf(id).busy[id] = ''
    homeOf(id).inbox[id] = {}
    i++
  }
  const windows = new Set(Object.keys(parent).map((id) => `sess:fm-${id}`))
  const seq: Record<string, number> = {}
  let mode: Mode = 'collapse'
  for (const e of events) {
    if (e.mode) mode = e.mode
    else if (e.state) homeOf(e.id!).status[e.id!] += `${WORD[e.state]}${e.state === 'working' || e.state === 'idle' ? '' : ` [key=${KEY}]`} [at=${at(e.id!, e.t)}]: ${e.text}\n`
    else if (e.to) {
      const inbox = homeOf(e.to).inbox[e.to]!
      inbox[`${pad(Object.keys(inbox).length + 1)}.msg`] = `schema=fm-task-inbox.v1\nat=${iso(at(e.to, e.t))}\n--\n${e.text}\n`
    } else if (e.busy !== undefined) {
      seq[e.id!] = (seq[e.id!] ?? 0) + 1
      homeOf(e.id!).busy[e.id!] = `v1 gen=g1 seq=${seq[e.id!]} state=${e.busy ? 'busy' : 'idle'} source=demo event=${e.busy ? 'prompt' : 'stop'} ts=${base + e.t}\n`
    } else if (e.window !== undefined) windows[e.window ? 'add' : 'delete'](`sess:fm-${e.id}`)
  }
  const files: RawRecords = { secondmates: SECONDMATES(scenario.decks), windows: [...windows], homes: out }
  return { files, mode }
}

// The data source: `read()` plays the scenario against the clock. The first read is second 0. `mode` is the layout mode
// the scenario has set at the last read.
export class MockDataSource implements DataSource {
  scenario: Scenario
  now: () => number | Promise<number>
  base: number | null
  mode: Mode

  constructor(scenario: Scenario, now: () => number | Promise<number>) {
    this.scenario = scenario
    this.now = now
    this.base = null
    this.mode = 'collapse'
  }

  async read(): Promise<RawRecords> {
    const now = await this.now()
    this.base ??= now
    const { files, mode } = play(this.scenario, this.base, now - this.base)
    this.mode = mode
    return files
  }
}
