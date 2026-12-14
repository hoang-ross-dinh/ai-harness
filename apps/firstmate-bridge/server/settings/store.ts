import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import { PrismaClient } from '../generated/prisma/client.js'
import { DEFAULTS, KEYS, isChoice, type Settings } from './choices.js'

export interface SettingsStore {
  get(): Promise<Settings>
  set(values: Partial<Settings>): Promise<Settings>
  close(): Promise<void>
}

const inside = (dir: string, path: string) => {
  const r = relative(resolve(dir), resolve(path))
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}

// Opens the database file in `dataDir`. The file never sits in a firstmate home: Bridge writes only here, and a home is read-only to it.
// The schema comes from `prisma migrate deploy` (the start script and the tests run it), not from this code.
export function openStore(dataDir: string, homes: string[] = []): SettingsStore {
  const file = resolve(dataDir, 'bridge.db')
  const home = homes.find((h) => inside(h, file))
  if (home) throw new Error('settings: the data folder must be outside every firstmate home')
  mkdirSync(dirname(file), { recursive: true })
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${file}` }) })

  const get = async (): Promise<Settings> => {
    const out: Settings = { ...DEFAULTS }
    for (const row of await db.setting.findMany()) {
      // A stored value that is no longer a listed choice (an older or edited database) falls back to the default.
      if ((KEYS as string[]).includes(row.key) && isChoice(row.key as keyof Settings, row.value)) (out as Record<string, string>)[row.key] = row.value
    }
    return out
  }
  return {
    get,
    // One transaction, so a stored change is all of its keys or none.
    async set(values) {
      await db.$transaction(
        Object.entries(values).map(([key, value]) => db.setting.upsert({ where: { key }, create: { key, value: value! }, update: { value: value! } })),
      )
      return get()
    },
    close: () => db.$disconnect(),
  }
}
