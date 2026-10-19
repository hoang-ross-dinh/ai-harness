// quarterdeck data source: the one seam between the records and the pane.
// A data source is an object with one method, `read()`, that returns a promise of `files`, the raw-record shape that
// feed.buildCrew takes (second-mate list text, window list, and per home the meta, status, busy-state, permission marker and inbox texts),
// or null when nothing can be shown yet. It may also have a `mode` ('collapse' or 'cap') that the pane draws in place of
// the stored mode (the demo has one). The pane takes a source and a refresh interval and nothing else knows where the
// records come from. `FileDataSource` reads the firstmate home. `MockDataSource` (data/mock.ts) plays a scenario.
import type { DataSource, ReaderHost } from '../types.js'
import { type Cache, readFiles } from './reader.js'

// The records of a firstmate home on disk, read only. `cache` keeps the last good text of each file across reads.
export function fileSource($: ReaderHost, root: unknown, cache: Cache): DataSource {
  return { read: () => readFiles($, cache, root) }
}
