// quarterdeck crew: the view model of the pane. The shared records package (packages/firstmate-records, generated copy in
// model/record-crew.ts) builds the crew. This file only shapes it for the pane: an age text in place of a time, the meta kind
// of a worker, and a remote deck as one `remote, not shown` line. Pure functions. No I/O, no mods API.
import type { Crew, Kind, Message, Station } from '../types.js'
import { BOX_MAX } from './box.js'
import { buildCrew as buildRecordCrew, firstmateOf as firstmateRecord } from './record-crew.js'
import { parseMeta } from './record-parse.js'
import type { CrewInput, Station as RecordStation } from './record-types.js'

export { isMainLine, shortName } from './record-crew.js'

// The pane's own choices. A worker is `ship` or `scout`, the pane does not yet draw a remote deck, every route of the list is
// a deck, and the pane keeps every message, because diffMessages compares whole polls.
const PANE = { workerKinds: ['ship', 'scout'], remoteDecks: false, checkIds: false, messageCap: Infinity }

// ageMs -> `now`, `Nm`, `Nh` or `Nd`
export function ageText(ageMs: number) {
  if (!Number.isFinite(ageMs)) return ''
  const min = Math.floor(Math.max(0, ageMs) / 60000)
  if (min < 1) return 'now'
  if (min < 60) return min + 'm'
  if (min < 1440) return Math.floor(min / 60) + 'h'
  return Math.floor(min / 1440) + 'd'
}
const ageOf = (at: number | null, now: number) => (at === null ? '' : ageText(now - at))

// The firstmate station: working while its newest message (messages is newest first) is under 2 minutes old.
// WHERE a `state/firstmate.busy-state` record exists, it gives the state like the other agents.
export function firstmateOf(messages: Message[], now: number, busyText?: unknown): Station {
  return firstmateStation(firstmateRecord(messages, now, busyText), now)
}
const firstmateStation = (s: RecordStation, now: number): Station => ({ id: s.id, name: s.name, state: s.state, age: ageOf(s.lastAt, now), last: s.last })

// files: the raw records of a data source (see data/source.ts). Returns { firstmate, decks: [{ mate, workers, lastAt }], messages }
// with the newest message first.
export function buildCrew(files: CrewInput = {}, now = Date.now()): Crew {
  const crew = buildRecordCrew(files, now, PANE)
  // `open` is an open decision: the pane marks it `◆`. The shared model says it as the reason of a waiting agent.
  const station = (s: RecordStation, kind: Kind): Station => ({ id: s.id, kind, name: s.name, state: s.state, open: s.reason === 'decision', reason: s.reason, age: ageOf(s.lastAt, now), last: s.last })
  const decks = crew.decks.map((d) => {
    if (d.remote) return { mate: { id: d.mate.id, kind: 'secondmate' as const, name: d.mate.name, state: 'idle' as const, age: '', last: 'remote, not shown' }, workers: [], remote: true as const, lastAt: d.lastAt }
    const meta = files.homes?.[d.mate.id]?.meta ?? {}
    return { mate: station(d.mate, 'secondmate'), workers: d.workers.map((w) => station(w, parseMeta(meta[w.id]).kind as Kind)), lastAt: d.lastAt }
  })
  return { firstmate: firstmateStation(crew.firstmate, now), decks, messages: crew.messages }
}

// prev and next are buildCrew results; prev is null on the first poll.
// Returns the new flights (none on the first poll) and the newest log rows (as many as the largest box, BOX_MAX: the pane shows as many as its Box setting holds).
// Only a message under 30 s old flies, so a new agent's old history never bursts. It still shows in the log.
// The caller keeps the last known crew and never passes a failed or empty read as `next`.
export function diffMessages(prev: Crew | null, next: Crew, now = Date.now()): { flights: Message[]; log: Message[] } {
  const seen = new Set((prev?.messages ?? []).map((m) => m.id))
  const flights = prev ? next.messages.filter((m) => !seen.has(m.id) && now - m.at < 30000) : []
  return { flights, log: next.messages.slice(0, BOX_MAX) }
}
