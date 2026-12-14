import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildCrew } from '../server/crew/model.js'
import { createReader, nodeFs, type Fs } from '../server/crew/reader.js'
import type { CrewInput, Crew } from '../server/crew/types.js'

export const FIXTURES = resolve('fixtures')
export const MAIN = resolve(FIXTURES, 'homes/main')
export const expected = JSON.parse(readFileSync(resolve(FIXTURES, 'expected.json'), 'utf8')) as {
  now: number
  rootToken: string
  marks: Record<string, { home: string; role: string; mark: string }>
  ignoredPermissionMarker: string[]
  cutReport: string
  cutMessage: string
  quietDeck: string
  oldestMessageDaysAgo: number
}
export const windowList = () => readFileSync(resolve(FIXTURES, 'windows.txt'), 'utf8').split('\n').filter(Boolean)

// `/fixture-root` in the second-mate list stands for the fixtures directory.
export const fixtureFs = (base: Fs = nodeFs): Fs => ({
  list: (d) => base.list(d),
  read: async (p) => (await base.read(p)).replaceAll(expected.rootToken, FIXTURES),
})

export async function readFixtures(fs: Fs = fixtureFs(), windows: string[] | null = windowList()) {
  return createReader(fs, async () => windows)(MAIN)
}
export async function fixtureCrew(): Promise<Crew> {
  const { files } = await readFixtures()
  return buildCrew(files!, expected.now)
}
export const stations = (c: Crew) => Object.fromEntries([c.firstmate, ...c.decks.flatMap((d) => [d.mate, ...d.workers])].map((s) => [s.id, s]))

// A one-deck input for the edge cases that the fixtures do not cover.
export function oneDeck(worker: { status?: string; busy?: string; attention?: string; meta?: string }, windows: string[] | null = null): CrewInput {
  return {
    secondmates: '- d-mate - deck (home: /x/d; scope: s; projects: p; added 2026-01-01)',
    windows,
    homes: {
      firstmate: { meta: { 'd-mate': 'window=w:m\nkind=secondmate\nbusy_gen=g1\nspawn_gen=s1.1.0' }, status: {}, busy: {}, attention: {}, inbox: {} },
      'd-mate': {
        meta: { w1: worker.meta ?? 'window=w:w1\nkind=worker\nbusy_gen=g1\nspawn_gen=s2.1.1' },
        status: { w1: worker.status ?? '' },
        busy: { w1: worker.busy ?? '' },
        attention: { w1: worker.attention ?? '' },
        inbox: {},
      },
    },
  }
}
export const worker1 = (c: Crew) => c.decks[0]!.workers[0]!
