// Format checks for the synthetic firstmate records. Each check returns an error text, or null when the record is well formed.
// The reader of a later phase replaces these with its own parsers, and the suite keeps failing on any record that does not parse.
export type Check = (text: string) => string | null

const lines = (t: string) => t.split('\n').filter(Boolean)
const kv = (t: string) => Object.fromEntries(lines(t).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))

export const checkMeta: Check = (t) => {
  const m = kv(t)
  for (const k of ['window', 'kind', 'busy_gen', 'spawn_gen']) if (!m[k]) return `meta lacks ${k}`
  return ['worker', 'ship', 'scout', 'secondmate'].includes(m.kind!) ? null : `meta kind ${m.kind}`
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

// A local route names a home under the fixture root. A remote route names a host and a root on that host, and its home is under that root.
const LOCAL = /^- [\w.-]+ - .+ \(home: \/fixture-root\/homes\/[\w-]+; scope: [^;]+; projects: [^;]+; added \d{4}-\d{2}-\d{2}\)$/
const REMOTE = /^- [\w.-]+ - .+ \(host: [\w-]+; root: \/srv\/fm; home: \/srv\/fm\/homes\/[\w-]+; scope: [^;]+; projects: [^;]+; added \d{4}-\d{2}-\d{2}\)$/
export const checkSecondmates: Check = (t) => {
  const ls = lines(t)
  if (ls.length === 0) return 'secondmates list is empty'
  for (const l of ls) if (!LOCAL.test(l) && !REMOTE.test(l)) return `secondmates line does not parse: ${l}`
  return null
}

// The records of a mirror. `.source` is `<id> <host> <home>`, `.link` is `live <epoch>` or `lost <epoch> <reason>`, and `windows` lists
// one window name for each line. `.omitted` lists record paths and is absent when none was left out.
export const checkSource: Check = (t) => (/^[\w.-]+ [\w-]+ \/srv\/fm\/homes\/[\w-]+\n?$/.test(t) ? null : `source does not parse: ${t}`)
export const checkLink: Check = (t) => (/^(live \d+|lost \d+ .+)\n?$/.test(t) ? null : `link does not parse: ${t}`)
export const checkWindows: Check = (t) => (lines(t).length > 0 && lines(t).every((l) => /^[\w.:-]+$/.test(l)) ? null : 'windows needs one window name for each line')
export const checkOmitted: Check = (t) => (lines(t).length > 0 && lines(t).every((l) => /^state\/[\w./-]+$/.test(l)) ? null : 'omitted needs one record path for each line')

// The tasks-axi markdown backlog: `## ` section headings, task bullets, and indented body lines below a bullet.
const BULLET = /^- \[[ x]\] [A-Za-z0-9][\w.-]* - .+$/
export const checkBacklog: Check = (t) => {
  const ls = lines(t)
  if (!ls.some((l) => BULLET.test(l))) return 'backlog has no task bullet'
  for (const l of ls) if (!/^(# |## )/.test(l) && !BULLET.test(l) && !l.startsWith('  ')) return `backlog line does not parse: ${l}`
  return null
}
// The board recap file: schema fm-recap.v1 and a `tasks` object.
export const checkRecap: Check = (t) => {
  try {
    const doc = JSON.parse(t) as { schema?: unknown; tasks?: unknown }
    return doc.schema === 'fm-recap.v1' && typeof doc.tasks === 'object' && doc.tasks !== null ? null : 'recap is not fm-recap.v1 with tasks'
  } catch {
    return 'recap is not JSON'
  }
}

export function checkFor(path: string): Check | null {
  if (path.endsWith('backlog.md')) return checkBacklog
  if (path.endsWith('recap.json')) return checkRecap
  if (path.endsWith('.meta')) return checkMeta
  if (path.endsWith('.status')) return checkStatus
  if (path.endsWith('.busy-state')) return checkBusy
  if (path.endsWith('.inbox.attention')) return checkAttention
  if (path.endsWith('.msg')) return checkMessage
  if (path.endsWith('secondmates.md')) return checkSecondmates
  const name = path.split('/').pop()
  if (name === '.source') return checkSource
  if (name === '.link') return checkLink
  if (name === 'windows') return checkWindows
  if (name === '.omitted') return checkOmitted
  return null
}
