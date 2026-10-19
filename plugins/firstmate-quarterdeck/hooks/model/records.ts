// quarterdeck records: the empty record of a home. Pure, no `$`, no I/O.
import type { HomeRecords } from '../types.js'

// A home with no records. Null-prototype maps: an id like `__proto__` is a plain key.
export function emptyHome(): HomeRecords {
  return { meta: Object.create(null), status: Object.create(null), busy: Object.create(null), attention: Object.create(null), inbox: Object.create(null) }
}
