// Status lines that the main firstmate writes (its own bookkeeping) are no messages from the mate and not the mate's activity.
// Synthetic records in the real record formats.
import { expect, test } from 'claude-code/testing'
import { buildCrew } from '../hooks/model/crew.js'

const AT = 1796469661
const iso = new Date(AT * 1000).toISOString().replace('.000', '')
const MATE = 'mate-x'

// One second mate with the given status log and inbox. The mate's own line `working` stands at AT - 600.
const crewOf = (status: string, inbox: Record<string, string> = {}) =>
  buildCrew(
    {
      secondmates: `- ${MATE} - synthetic mate (home: /tmp/none; scope: x; projects: none; added 2026-12-05)\n`,
      windows: null,
      homes: { firstmate: { meta: { [MATE]: 'kind=secondmate\n' }, status: { [MATE]: status }, busy: {}, attention: {}, inbox: { [MATE]: inbox } } },
    },
    (AT + 5) * 1000,
  )
const MINE = `working [at=${AT - 600}]: mate text\n`
const ups = (c: ReturnType<typeof crewOf>) => c.messages.filter((m) => m.dir === 'up').map((m) => m.text)
const mate = (c: ReturnType<typeof crewOf>) => c.decks[0]!.mate

// Each case is one phrase of the main firstmate. WHY each source: the mod cannot see an author, so it pins the wording of the writer.
const MAIN_LINES: [string, string][] = [
  // bin/fm-captain-hold.sh moves a captain hold to the main home as a `captain-held` line.
  ['captain-held transfer', `captain-held [key=hold-a] [at=${AT}]: tracked by main`],
  // bin/fm-send.sh `--resolve-key` appends this close in the same call that enqueues the answer.
  ['resolved answered:', `resolved [key=default] [at=${AT}]: answered: the answer text`],
  // bin/fm-pending-reply-lib.sh closes a pending reply with this text.
  ['resolved pending-reply-resolved:', `resolved [key=other] [at=${AT}]: pending-reply-resolved: reply came`],
  // bin/fm-pending-reply-lib.sh raises the missed-reply alarm as a blocked line with a pending-reply- key.
  ['blocked pending-reply- key', `blocked [key=pending-reply-0123456789abcdef] [at=${AT}]: pending-reply-missed: no reply`],
  // The same library closes it by key, whatever the text says.
  ['resolved pending-reply- key', `resolved [key=pending-reply-0123456789abcdef] [at=${AT}]: closed`],
  // bin/fm-watch.sh and bin/fm-supervise-daemon.sh raise the overdue-pause alarm with a paused-overdue- key.
  ['blocked paused-overdue- key', `blocked [key=paused-overdue-task-1] [at=${AT}]: paused too long`],
  // ... and close it by key.
  ['resolved paused-overdue- key', `resolved [key=paused-overdue-task-1] [at=${AT}]: resumed`],
]

for (const [name, line] of MAIN_LINES) {
  test(`a main-written line (${name}) is no message from the mate and not its last text or activity`, () => {
    const c = crewOf(MINE + line + '\n')
    expect(ups(c)).toEqual(['mate text'])
    expect(mate(c).last).toBe('mate text')
    expect(mate(c).age).toBe('10m') // the age is the mate's own line, 600 s old, not the main line at 5 s
  })
}

test('a main line alone leaves the mate row without text, and its state idle', () => {
  const c = crewOf(`resolved [key=default] [at=${AT}]: answered: x\n`)
  expect(ups(c)).toEqual([])
  expect(mate(c)).toMatchObject({ last: '', state: 'idle' }) // not `working`: a `resolved` last line would make it so
})

test('the answer close still closes the open decision, and it draws no message', () => {
  const asked = `needs-decision [key=default] [at=${AT - 300}]: pick A or B\n`
  expect(mate(crewOf(asked)).state).toBe('waiting')
  const c = crewOf(asked + `resolved [key=default] [at=${AT}]: answered: A\n`)
  expect(mate(c).state).toBe('idle') // closed, and the last own line is the question: no working mark from main's line
  expect(ups(c)).toEqual(['pick A or B'])
})

test('lines that look alike but come from the mate stay messages', () => {
  const own = [
    `resolved [key=default] [at=${AT}]: captain hold x: released`, // the mate's own publish (bin/fm-captain-hold.sh), not `answered:`
    `working [key=pending-reply-0123456789abcdef] [at=${AT + 1}]: a key alone is not enough for a verb that is not blocked or resolved`,
    `blocked [key=my-key] [at=${AT + 2}]: stuck`,
    `resolved [key=my-key] [at=${AT + 3}]: unblocked`,
  ]
  const c = crewOf(own.join('\n') + '\n')
  expect(ups(c)).toHaveLength(4)
  expect(mate(c).last).toBe('unblocked')
})

// The synthetic reproduction of the review: one `fm-send --resolve-key` writes the answer into the inbox and the close into the log.
test('one answer gives the down message only', () => {
  const c = crewOf(
    `needs-decision [key=default] [at=${AT - 300}]: pick A or B\nresolved [key=default] [at=${AT}]: answered: Captain answer: "A"\n`,
    { 'handled/1.msg': `schema=fm-task-inbox.v1\nat=${iso}\nbody-terminator=1\n--\nCaptain answer: "A"\n` },
  )
  const atAnswer = c.messages.filter((m) => m.at === AT * 1000)
  expect(atAnswer.map((m) => [m.dir, m.from, m.to, m.text])).toEqual([['down', 'firstmate', MATE, 'Captain answer: "A"']])
})
