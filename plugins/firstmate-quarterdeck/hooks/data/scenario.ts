// quarterdeck demo scenario: data only. A scenario is a roster and a list of events by second. A new scenario is new data.
// Every name and text here is synthetic. The mock data source (data/mock.ts) turns the events into raw firstmate records.
// Timing: the records carry whole-second `at=` values like real ones, so events that must stay in order are at least
// 1 s apart. The roster order is the dispatch order of the workers (their `spawn_gen`).
//
// Event kinds, each with `t`, the second of the scenario:
//   down(t, to, text)            an instruction to `to` from its parent (an inbox file of `to`)
//   report(t, id, state, text)   a status line of `id`: working, idle, waiting (opens a question), resolved
//   busy(t, id, on)              the busy-state record of `id`: busy when `on`, idle when not
//   stop(t, id) / start(t, id)   the window of `id` is gone / back
//   age(t, deck, minutes)        what the deck has sent and received so far is `minutes` older (a quiet deck, in short time)
//   mode(t, name)                the layout mode the pane draws: collapse or cap
import type { Mode, Scenario, ScenarioEvent } from '../types.js'

export const down = (t: number, to: string, text: string): ScenarioEvent => ({ t, to, text })
export const report = (t: number, id: string, state: NonNullable<ScenarioEvent['state']>, text: string): ScenarioEvent => ({ t, id, state, text })
export const busy = (t: number, id: string, on: boolean): ScenarioEvent => ({ t, id, busy: on })
export const stop = (t: number, id: string): ScenarioEvent => ({ t, id, window: false })
export const start = (t: number, id: string): ScenarioEvent => ({ t, id, window: true })
export const age = (t: number, deck: string, minutes: number): ScenarioEvent => ({ t, deck, minutes })
export const mode = (t: number, name: Mode): ScenarioEvent => ({ t, mode: name })

// Second mate -> workers. alpha-mate has 4 workers, so cap mode shows 2 and `+2 more`.
const DECKS: Scenario['decks'] = {
  'alpha-mate': ['alpha-worker-1', 'alpha-worker-2', 'alpha-worker-3', 'alpha-worker-4'],
  'beta-mate': ['beta-worker-1', 'beta-worker-2'],
  'gamma-mate': ['gamma-worker-1', 'gamma-worker-2'],
}

export const TOUR: Scenario = {
  name: 'tour',
  decks: DECKS,
  length: 64, // seconds: after this the records stay as they are
  events: [
    // 0-14 s: every agent stands by, then an instruction goes to each second mate, down to its workers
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
    // 15-24 s: the workers get busy and report up, then report their results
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
    // 25-37 s: a worker asks, its second mate asks the captain, the captain answers, and both resume
    report(25, 'alpha-worker-3', 'waiting', 'need a decision'),
    report(26, 'alpha-mate', 'waiting', 'option B or C?'),
    report(27, 'beta-worker-2', 'working', 'option A passes'), // not done: the window that closes at 37 s is a stop, not a finish
    report(28, 'beta-mate', 'idle', 'option A done'),
    age(30, 'gamma-mate', 12), // gamma-mate has been quiet for 12 minutes from here on
    down(32, 'alpha-mate', 'choose option B'),
    report(33, 'alpha-mate', 'resolved', 'relaying option B'),
    down(34, 'alpha-worker-3', 'go with option B'),
    report(35, 'alpha-worker-3', 'resolved', 'option B running'),
    // 36-48 s: a worker stops and restarts, and cap mode shows 2 workers per deck and `+2 more`
    stop(37, 'beta-worker-2'),
    mode(40, 'cap'),
    report(41, 'beta-mate', 'working', 'restarting a worker'),
    down(42, 'beta-worker-2', 'restart please'),
    start(43, 'beta-worker-2'),
    busy(43, 'beta-worker-2', true),
    report(44, 'beta-worker-2', 'working', 'restarted'),
    report(45, 'alpha-worker-4', 'waiting', 'pick a name'),
    down(47, 'alpha-mate', 'keep going'),
    report(48, 'alpha-worker-2', 'working', 'half done'),
    // 49-64 s: collapse mode again, the question is answered, and a message reopens the quiet deck
    report(51, 'beta-worker-2', 'idle', 'option B passes'),
    busy(51, 'beta-worker-2', false),
    mode(52, 'collapse'),
    report(53, 'alpha-worker-4', 'resolved', 'name picked'),
    report(54, 'alpha-mate', 'idle', 'wrapped up'),
    report(55, 'alpha-worker-4', 'idle', 'name done'),
    down(56, 'alpha-mate', 'thanks, all done'),
    down(58, 'gamma-mate', 'all hands check'), // a flight into the quiet deck opens it
  ],
}
