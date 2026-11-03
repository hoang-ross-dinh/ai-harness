// The collapse rule of a pane that is too short: idle and finished workers behind one `+N idle/done` line, at most 3 active workers for each open deck,
// quiet decks unchanged, cap mode unchanged, and no rule while the map fits or while the host gives no height.
import { expect, test } from 'claude-code/testing'
import type { Crew, State, Station } from '../hooks/types.js'
import { plan } from '../hooks/view/plan.js'
import { NOW } from './helpers/host.ts'

const station = (id: string, state: State): Station => ({ id, kind: 'ship', name: id, state, age: '1m', last: '' })
// One open deck for each entry of `decks`: the states of its workers. `quiet` decks have no message for 12 minutes.
const crewOf = (decks: State[][], quiet: number[] = []): Crew => ({
  firstmate: station('firstmate', 'working'),
  decks: decks.map((states, i) => ({
    lastAt: quiet.includes(i) ? NOW - 12 * 60 * 1000 : NOW,
    mate: { ...station(`mate-${i}`, 'working'), kind: 'secondmate' },
    workers: states.map((s, j) => station(`w${i}-${j}`, s)),
  })),
  messages: [],
})
const names = (p: ReturnType<typeof plan>, deck: number) => p.decks[deck]!.lines.map((l) => (l.kind === 'more' ? l.text : l.a.name))
const TIGHT = 17 // the box of 5 takes 6 rows: 3 decks of 6 lines do not fit, and 3 decks of 2 lines do

test('D1: stopped stays and idle goes first', () => {
  const p = plan(crewOf([['idle', 'stopped', 'idle', 'idle', 'idle', 'idle']]), { now: NOW, rows: 11, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-1', '+5 idle/done'])
})

test('D2: the rule starts only when the map does not fit', () => {
  const crew = crewOf([['idle', 'idle', 'idle'], ['working']])
  const fits = plan(crew, { now: NOW, rows: 40, box: 5 })
  expect(names(fits, 0)).toEqual(['mate-0', 'w0-0', 'w0-1', 'w0-2'])
  const none = plan(crew, { now: NOW, rows: undefined, box: 5 })
  expect(names(none, 0)).toEqual(['mate-0', 'w0-0', 'w0-1', 'w0-2'])
  const tight = plan(crew, { now: NOW, rows: 12, box: 5 })
  expect(names(tight, 0)).toEqual(['mate-0', '+3 idle/done'])
  expect(names(tight, 1)).toEqual(['mate-1', 'w1-0']) // the rule did not touch the deck with no idle worker
})

test('D2: the cut still ends a map that does not fit after the rule', () => {
  const p = plan(crewOf([['working', 'working', 'working'], ['working', 'working', 'working']]), { now: NOW, rows: 10, box: 5 })
  expect(p.more).not.toBeNull()
})

test('D2: all second mates stay in view where the rule saves the rows', () => {
  const crew = crewOf([Array(5).fill('idle'), Array(5).fill('idle'), Array(5).fill('idle')] as State[][])
  const p = plan(crew, { now: NOW, rows: TIGHT, box: 5 })
  expect(p.decks).toHaveLength(3)
  expect(p.more).toBeNull()
})

test('D3: cap mode keeps its own rule, at a height where the deck fits and at one where it does not', () => {
  const crew = crewOf([['idle', 'idle', 'idle', 'idle']])
  expect(names(plan(crew, { now: NOW, rows: 20, box: 5, mode: 'cap' }), 0)).toEqual(['mate-0', 'w0-0', 'w0-1', '+2 more'])
  expect(names(plan(crew, { now: NOW, mode: 'cap' }), 0)).toEqual(['mate-0', 'w0-0', 'w0-1', '+2 more'])
  const short = plan(crew, { now: NOW, rows: 11, box: 5, mode: 'cap' })
  expect(short.decks.flatMap((d) => d.lines.map((l) => (l.kind === 'more' ? l.text : '')))).not.toContain('+4 idle/done') // the cut is the map cut, never the rule
})

test('O1, O2: the rule hits every open deck at once, and the line is the last of its deck', () => {
  // 6 + 2 idle workers. Trimming the first deck alone would fit (7 rows), yet the second deck is trimmed too.
  const p = plan(crewOf([Array(6).fill('idle'), Array(2).fill('idle')] as State[][]), { now: NOW, rows: 13, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', '+6 idle/done'])
  expect(names(p, 1)).toEqual(['mate-1', '+2 idle/done'])
  expect(p.more).toBeNull()
})

test('O5: no pane height, no rule, whatever the crew', () => {
  const p = plan(crewOf([Array(6).fill('idle'), Array(6).fill('idle')] as State[][]), { now: NOW })
  expect(names(p, 0)).toHaveLength(7)
  expect(names(p, 1)).toHaveLength(7)
})

test('a remote deck stays open and follows the rule', () => {
  const crew = crewOf([['idle', 'idle', 'idle', 'idle']])
  crew.decks[0]!.remote = true
  crew.decks[0]!.lastAt = null // a remote deck is never quiet
  const p = plan(crew, { now: NOW, rows: 11, box: 5 })
  expect(p.decks[0]!.collapsed).toBe(false)
  expect(names(p, 0)).toEqual(['mate-0', '+4 idle/done'])
})

test('the cut through a trimmed deck counts the hidden workers and the dropped units', () => {
  // One deck of 3 working and 4 idle workers: trimmed to the mate, 3 workers and `+4 idle/done` (5 units), 3 rows of room for units.
  const p = plan(crewOf([['working', 'working', 'working', 'idle', 'idle', 'idle', 'idle']]), { now: NOW, rows: 12, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-0', 'w0-1'])
  expect(p.more!.text).toBe('+5 more') // the third working worker and the 4 idle workers
})

test('D4: at most 3 active workers, most urgent chosen, drawn in feed order', () => {
  const p = plan(crewOf([['working', 'working', 'working', 'stopped', 'waiting']]), { now: NOW, rows: 13, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-0', 'w0-3', 'w0-4', '+2 more']) // the waiting and the stopped worker kept, one working worker
})

test('D4: 2 active and 4 idle workers draw `+4 idle/done`', () => {
  const p = plan(crewOf([['idle', 'working', 'idle', 'working', 'idle', 'idle']]), { now: NOW, rows: 12, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-1', 'w0-3', '+4 idle/done'])
})

test('D4: no hidden worker, no line; a quiet deck stays one line', () => {
  const p = plan(crewOf([['working', 'working', 'working'], ['idle', 'idle']], [1]), { now: NOW, rows: 13, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-0', 'w0-1', 'w0-2'])
  expect(p.decks[1]!.collapsed).toBe(true)
})

test('F2: hidden workers that wait add `, W ◆` to the deck line, and the cut counts them', () => {
  const crew = crewOf([['waiting', 'waiting', 'waiting', 'waiting', 'waiting']])
  const p = plan(crew, { now: NOW, rows: 13, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-0', 'w0-1', 'w0-2', '+2 more, 2 ◆'])
  expect(p.decks[0]!.lines.at(-1)).toMatchObject({ kind: 'more', waiting: true })
  // a pane that cuts the deck drops the line and counts the hidden workers that wait: 2 hidden + the units dropped with it
  const cut = plan(crew, { now: NOW, rows: 12, box: 5 })
  expect(cut.more!.text).toBe('+3 more, 3 ◆') // w0-2 and the line with its 2 hidden workers
  // no waiting worker among the hidden ones: no marker
  const none = plan(crewOf([['working', 'working', 'working', 'working', 'waiting']]), { now: NOW, rows: 13, box: 5 })
  expect(names(none, 0).at(-1)).toBe('+2 more')
})

test('D5: a finished worker takes no active slot and counts in the `+N idle/done` line', () => {
  // 3 working and 2 finished workers: the 3 working ones keep the 3 slots, the 2 finished ones collapse.
  const p = plan(crewOf([['finished', 'working', 'working', 'finished', 'working']]), { now: NOW, rows: 13, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-1', 'w0-2', 'w0-4', '+2 idle/done'])
})

test('D5: idle and finished workers share one count, and a finished worker ranks after an active one', () => {
  const a = plan(crewOf([['finished', 'idle', 'working']]), { now: NOW, rows: 11, box: 5 })
  expect(names(a, 0)).toEqual(['mate-0', 'w0-2', '+2 idle/done'])
  const b = plan(crewOf([['finished', 'finished']]), { now: NOW, rows: 10, box: 5 })
  expect(names(b, 0)).toEqual(['mate-0', '+2 idle/done'])
})

test('D5: with more than 3 active workers, `+N more` counts the finished worker and the hidden waiting workers keep the marker', () => {
  // 5 waiting workers keep 3 slots (w0-0 to w0-2). The 2 hidden waiting workers and the finished one are behind one line.
  const p = plan(crewOf([['waiting', 'waiting', 'waiting', 'waiting', 'waiting', 'finished']]), { now: NOW, rows: 14, box: 5 })
  expect(names(p, 0)).toEqual(['mate-0', 'w0-0', 'w0-1', 'w0-2', '+3 more, 2 ◆'])
})
