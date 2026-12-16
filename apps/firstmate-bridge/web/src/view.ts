// What the crew map shows for a station. Pure: the same marks and groups as the Quarterdeck pane.
import type { Crew, Link, Station, State } from '../../server/crew/types'
import type { Hue } from './theme'
import { relativeText } from './time'

export interface Mark {
  glyph: string
  label: string
  // The short tooltip of the mark, in the words of the legend.
  tip: string
  // The hue of the colour preset that colours the mark. `text` keeps the plain text colour.
  tone: Hue | 'text'
}
export const FIRSTMATE_MARK: Mark = { glyph: '⎈', label: 'firstmate', tip: 'the firstmate', tone: 'text' }
export const STATE_MARKS: Record<State, Mark> = {
  working: { glyph: '●', label: 'working', tip: 'busy now', tone: 'working' },
  idle: { glyph: '○', label: 'idle', tip: 'nothing running', tone: 'idle' },
  waiting: { glyph: '◆', label: 'waiting for your answer', tip: 'waits for you', tone: 'waiting' },
  stopped: { glyph: '✖', label: 'stopped', tip: 'stopped unexpectedly', tone: 'stopped' },
  finished: { glyph: '✓', label: 'finished (done, gone)', tip: 'done, then gone', tone: 'idle' },
}
export const markOf = (s: Pick<Station, 'state'>): Mark => STATE_MARKS[s.state] ?? STATE_MARKS.idle

// The mark and the text of a remote deck whose link is lost, or null while the link is live. A record with no time has no age to show.
export const LINK_MARK = '⚠'
export const linkText = (link: Link | undefined, now: number): string | null =>
  !link || link.state === 'live' ? null : `link lost ${link.at === null ? '' : relativeText(link.at, now) + ' '}(${link.reason})`

const QUIET: State[] = ['idle', 'finished']

// Collapse mode: idle and finished workers sit behind one `+N idle/done` line. Working, waiting and stopped workers stay,
// because the captain must see them. Without collapse every worker shows.
export function groupWorkers(workers: Station[], collapse: boolean): { shown: Station[]; hidden: number } {
  if (!collapse) return { shown: workers, hidden: 0 }
  const shown = workers.filter((w) => !QUIET.includes(w.state))
  return { shown, hidden: workers.length - shown.length }
}

// The words and the order of the state counters above the crew map. `finished` reads `done`, as the legend of a mate's log does.
export const COUNTER_STATES: State[] = ['working', 'waiting', 'stopped', 'finished', 'idle']
export const STATE_WORDS: Record<State, string> = { working: 'working', waiting: 'waiting', stopped: 'stopped', finished: 'done', idle: 'idle' }

// Every agent on the map counts once, whatever the collapse setting hides.
export function countByState(crew: Crew): Record<State, number> {
  const n: Record<State, number> = { working: 0, waiting: 0, stopped: 0, finished: 0, idle: 0 }
  for (const s of [crew.firstmate, ...crew.decks.flatMap((d) => [d.mate, ...d.workers])]) n[s.state] += 1
  return n
}

// ---- the stats line of a collapsed second mate ----
export interface WorkerStats {
  total: number
  // Only the states that have a worker, in the order of the counters above the map.
  counts: { state: State; n: number }[]
}
export function workerStats(workers: Pick<Station, 'state'>[]): WorkerStats {
  const counts = COUNTER_STATES.map((state) => ({ state, n: workers.filter((w) => w.state === state).length })).filter((c) => c.n > 0)
  return { total: workers.length, counts }
}
export const workersWord = (n: number): string => `${n} ${n === 1 ? 'worker' : 'workers'}`

// `6 workers: 3 working, 1 stopped, 2 done`. Every worker counts, whatever the Collapse idle/done setting hides.
export function statsText(workers: Pick<Station, 'state'>[]): string {
  const { total, counts } = workerStats(workers)
  return counts.length ? `${workersWord(total)}: ${counts.map((c) => `${c.n} ${STATE_WORDS[c.state]}`).join(', ')}` : workersWord(total)
}

// ---- the fold of a second mate ----
// `closed` holds the mates that show only their stats line. `byHand` holds the ones the person folded with the chevron.
// A message into a mate that is closed and not in `byHand` opens it. The state is local to the tab and is not a setting.
export interface Fold {
  closed: ReadonlySet<string>
  byHand: ReadonlySet<string>
}
export const foldOf = (closed: Iterable<string> = []): Fold => ({ closed: new Set(closed), byHand: new Set() })

// One chevron press. The sets are never changed in place. Opening by hand clears the mark, so the mate can fold itself again.
export function flipFold({ closed, byHand }: Fold, id: string): Fold {
  const c = new Set(closed)
  const h = new Set(byHand)
  if (c.delete(id)) h.delete(id)
  else {
    c.add(id)
    h.add(id)
  }
  return { closed: c, byHand: h }
}

// A mate that is idle with only idle or done workers is quiet. The live page starts it folded, so a quiet deck costs one line.
export const quietDecks = (crew: Crew): string[] => crew.decks.filter((d) => d.mate.state === 'idle' && d.workers.every((w) => QUIET.includes(w.state))).map((d) => d.mate.id)

// The ids of the messages that were not seen before. The first call (`seen` undefined) only learns the ids, so history never opens a mate.
export function openForMessages(fold: Fold, crew: Crew, seen: ReadonlySet<string> | undefined): { fold: Fold; seen: Set<string> } {
  const ids = new Set(crew.messages.map((m) => m.id))
  if (!seen) return { fold, seen: ids }
  const deckOf = new Map(crew.decks.flatMap((d) => [d.mate, ...d.workers].map((s) => [s.id, d.mate.id] as const)))
  const wake = new Set(
    crew.messages
      .filter((m) => !seen.has(m.id))
      .flatMap((m) => [deckOf.get(m.from), deckOf.get(m.to)])
      .filter((id): id is string => id !== undefined && fold.closed.has(id) && !fold.byHand.has(id)),
  )
  if (!wake.size) return { fold, seen: ids }
  return { fold: { closed: new Set([...fold.closed].filter((id) => !wake.has(id))), byHand: fold.byHand }, seen: ids }
}
