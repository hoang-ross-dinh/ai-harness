// The reader of the Bridge: the shared reader (packages/firstmate-records) on the Node file system and the local tmux window list.
// The shared reader reads and never writes, and `nodeFs` has no write method, so a write is not expressible here.
// The declared record paths are listed in records/record-reader.ts.
import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import type { Fs, Windows } from './records/record-types.js'

export { createReader, safeHome } from './records/record-reader.js'
export type { Fs, ReadResult, Windows } from './records/record-types.js'

// A missing path rejects with ENOENT, as the shared reader expects.
export const nodeFs: Fs = {
  read: (p) => readFile(p, 'utf8'),
  list: async (d) => (await readdir(d, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name),
}

// A fixed argv and no shell. The window list is how a gone agent is told from a live one.
export const tmuxWindows: Windows = () =>
  new Promise((resolve) =>
    execFile('tmux', ['list-windows', '-a', '-F', '#{session_name}:#{window_name}'], { timeout: 1500 }, (err, out) => resolve(err ? null : out.split('\n').filter(Boolean))),
  )
