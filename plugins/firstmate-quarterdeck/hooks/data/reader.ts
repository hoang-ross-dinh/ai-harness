// quarterdeck reader: reads the firstmate records and the tmux window list, read only. The reading is the shared records
// package (packages/firstmate-records, generated copy in data/record-reader.ts). This file gives it the host `$`: it uses only
// $.fs.exists, $.fs.read, $.fs.list and $.process.run (a fixed argv, no shell).
// readFiles returns the `files` input of buildCrew, or null when nothing can be shown yet.
import type { RawRecords, ReaderHost } from '../types.js'
import { createRecordReader, safeHome } from './record-reader.js'
import { TMUX_TIMEOUT_MS } from './names.js'

export { safeHome }

const TMUX = ['tmux', 'list-windows', '-a', '-F', '#{session_name}:#{window_name}']

// The pane's own choices: no remote deck is read yet, every route of the list is read, and a home with no second-mate list
// is read as one second-mate home.
const PANE = { mirrors: false, checkIds: false, selfHome: true }

// One cache per home: the shared reader keeps each path's last good text, so a file that is missing, unreadable or unlistable
// shows its last known state.
export type Cache = ReturnType<typeof createRecordReader>
export function createCache(): Cache {
  return createRecordReader(PANE)
}

// The shared reader tells a missing file by the ENOENT code. The host has `exists` for that, so a missing file becomes that error.
const MISSING = Object.assign(new Error('missing'), { code: 'ENOENT' })

async function readWindows($: ReaderHost): Promise<string[] | null> {
  try {
    const r = await $.process.run(TMUX, { timeoutMs: TMUX_TIMEOUT_MS })
    return r.exitCode === 0 ? r.stdout.split('\n').filter(Boolean) : null
  } catch {
    return null
  }
}

// Returns null when nothing can be shown yet: the root is unsafe, the list was never readable and the root has no state,
// or the main home cannot be listed.
export async function readFiles($: ReaderHost, cache: Cache, root: unknown): Promise<RawRecords | null> {
  const { files } = await cache(
    root,
    {
      read: async (p) => {
        if (!(await $.fs.exists(p))) throw MISSING
        return $.fs.read(p)
      },
      list: async (d) => (await $.fs.list(d)).filter((e) => e.kind === 'file').map((e) => e.name),
    },
    () => readWindows($),
  )
  if (!files) return null
  // The pane reads no mirror, so `remote` is always empty, and its raw records have no such part.
  const { remote: _, ...raw } = files
  return raw
}
