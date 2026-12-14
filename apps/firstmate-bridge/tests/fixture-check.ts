// Format checks for the synthetic firstmate records. Each check returns an error text, or null when the record is well formed.
// The reader of a later phase replaces these with its own parsers, and the suite keeps failing on any record that does not parse.
export type Check = (text: string) => string | null

const lines = (t: string) => t.split('\n').filter(Boolean)
const kv = (t: string) => Object.fromEntries(lines(t).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))

export const checkMeta: Check = (t) => {
  const m = kv(t)
  for (const k of ['window', 'kind', 'busy_gen', 'spawn_gen']) if (!m[k]) return `meta lacks ${k}`
  return ['worker', 'secondmate'].includes(m.kind!) ? null : `meta kind ${m.kind}`
}

export const checkStatus: Check = (t) => {
  const ls = lines(t)
  if (ls.length === 0) return 'status is empty'
  for (const l of ls) if (!/^[a-z-]+( \[(key|at)=[^\]]*\])*: .+$/.test(l)) return `status line does not parse: ${l}`
  return null
}

export const checkBusy: Check = (t) => {
  const ls = t.replace(/\n$/, '').split('\n')
  if (ls.length !== 1) return 'busy-state must be one line'
  return /^v1 gen=[\w.-]+ seq=\d+ state=(busy|idle|unknown) source=[\w.-]+ event=[\w.-]+ ts=\d+$/.test(ls[0]!) ? null : `busy-state does not parse: ${ls[0]}`
}

export const checkAttention: Check = (t) => {
  const m = kv(t)
  return /^\d+$/.test(m.at ?? '') && m.message ? null : 'attention marker needs a numeric at and a message'
}

export const checkMessage: Check = (t) => {
  const ls = t.split('\n')
  const cut = ls.indexOf('--')
  if (cut < 0) return 'message has no -- line'
  const head = kv(ls.slice(0, cut).join('\n'))
  if (head.schema !== 'fm-task-inbox.v1') return 'message schema is not fm-task-inbox.v1'
  if (Number.isNaN(Date.parse(head.at ?? ''))) return 'message at is not a time'
  return ls.slice(cut + 1).join('\n').trim() ? null : 'message body is empty'
}

export const checkSecondmates: Check = (t) => {
  const ls = lines(t)
  if (ls.length === 0) return 'secondmates list is empty'
  for (const l of ls) if (!/^- [\w.-]+ - .+ \(home: \/fixture-root\/homes\/[\w-]+; scope: [^;]+; projects: [^;]+; added \d{4}-\d{2}-\d{2}\)$/.test(l)) return `secondmates line does not parse: ${l}`
  return null
}

export function checkFor(path: string): Check | null {
  if (path.endsWith('.meta')) return checkMeta
  if (path.endsWith('.status')) return checkStatus
  if (path.endsWith('.busy-state')) return checkBusy
  if (path.endsWith('.inbox.attention')) return checkAttention
  if (path.endsWith('.msg')) return checkMessage
  if (path.endsWith('secondmates.md')) return checkSecondmates
  return null
}
