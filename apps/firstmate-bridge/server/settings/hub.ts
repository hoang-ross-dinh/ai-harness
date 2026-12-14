import { DEFAULTS, REFRESH_MS, type Settings } from './choices.js'
import type { SettingsStore } from './store.js'

export type SettingsListener = (settings: Settings) => void

// Holds the current settings in memory (loaded once at start), writes changes through the store and tells every listener.
// `current()` is synchronous so the poll can ask for its interval before each read.
export function createSettingsHub(store: SettingsStore, initial: Settings) {
  let current = initial
  const listeners = new Set<SettingsListener>()
  let queue: Promise<unknown> = Promise.resolve() // updates apply one at a time, so listeners see them in store order

  return {
    current: () => current,
    refreshMs: () => REFRESH_MS[current.refresh],
    // The store call comes first: a failed write changes nothing in memory and pushes nothing.
    update(values: Partial<Settings>): Promise<Settings> {
      const run = queue.then(async () => {
        current = await store.set(values)
        for (const l of listeners) l(current)
        return current
      })
      queue = run.catch(() => undefined)
      return run
    },
    // Sends the current settings first, then each stored change. Returns the function that stops it.
    subscribe(l: SettingsListener): () => void {
      l(current)
      listeners.add(l)
      return () => void listeners.delete(l)
    },
  }
}
export type SettingsHub = ReturnType<typeof createSettingsHub>

// No file behind it. createApp falls back to this when no hub is given, which only tests and the gate check do.
export const memoryHub = (): SettingsHub => {
  let held = DEFAULTS
  return createSettingsHub({ get: async () => held, set: async (v) => (held = { ...held, ...v }), close: async () => undefined }, DEFAULTS)
}
