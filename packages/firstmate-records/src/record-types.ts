// The crew model and the raw records it is built from. Types only.
export type State = 'working' | 'idle' | 'waiting' | 'stopped' | 'finished'
export type Kind = 'secondmate' | 'worker'
export type Role = 'fm' | 'sm' | 'w'

export interface Station {
  id: string
  kind?: Kind
  name: string
  state: State
  // Why a waiting agent waits: an open decision, or a permission prompt. Null for every other state.
  reason: 'permission' | 'decision' | null
  // Time of the last report, in ms. A screen turns it into an age. The model carries no age text,
  // because text that changes with the clock would make an idle fleet look changed at every poll.
  lastAt: number | null
  last: string
  // The `host:` of the route, as written. Only the mate of a remote deck has it, so a screen can tell where the mate runs.
  host?: string
}
export interface Message {
  id: string
  at: number
  from: string
  to: string
  fromRole: Role
  toRole: Role
  dir: 'down' | 'up'
  text: string
}
// The link to a remote deck, from the `.link` record of its mirror. `at` is the time of the last event or of the loss, in ms,
// or null when no record says. The model carries no age text, for the same reason as `lastAt`.
export type Link = { state: 'live' } | { state: 'lost'; at: number | null; reason: string }
export interface Deck {
  mate: Station
  workers: Station[]
  lastAt: number | null
  remote?: true
  link?: Link // only a remote deck read from its mirror has one
}
export interface Crew {
  firstmate: Station
  decks: Deck[]
  messages: Message[]
}

export interface Route {
  id: string
  summary: string
  home: string
  remote: boolean
  host?: string // the `host:` of a remote route
}
export interface StatusLine {
  state: string
  key: string | null
  at: number | null
  text: string
}
export interface InboxMessage {
  schema: string
  at: number | null
  body: string
  firstLine: string
}
export interface BusyRecord {
  state: 'busy' | 'idle' | 'unknown'
  event: string
  ts: number
}
export interface Attention {
  at: number
  message: string
}

type Texts = Record<string, string>
export interface HomeRecords {
  meta: Texts
  status: Texts
  busy: Texts
  attention: Texts
  inbox: Record<string, Texts>
}
// What the reader takes from the mirror of a remote deck besides its home records. The `homes` entry of that deck holds the records.
export interface RemoteRecords {
  windows: string[] | null // the live windows on the remote host, or null when the mirror has no list, so no worker counts as gone
  link?: string // the text of `.link`
}
// What buildCrew reads. A home or a part of a home may be missing when it was never readable.
export interface CrewInput {
  secondmates?: string
  windows?: string[] | null
  homes?: Record<string, Partial<HomeRecords>>
  remote?: Record<string, RemoteRecords> // by route id, for a remote route whose mirror passed the identity check
}

// What one read of a home gives.
export interface ReadResult {
  files: (CrewInput & { secondmates: string; windows: string[] | null; homes: Record<string, HomeRecords> }) | null // null while nothing can be shown yet
  errors: string[] // the records that could not be read, as `<id>.<suffix>`, sorted
}

// The file system the reader takes. It has no write method, so a write is not expressible in the reader.
// A missing file or directory SHALL reject with an error whose `code` is `ENOENT`. Any other rejection is a failed read.
export interface Fs {
  read(path: string): Promise<string>
  list(dir: string): Promise<string[]> // names of the regular files in a directory
}
// Names of the live windows (`session:window`), or null when unknown. Null means no agent counts as gone.
export type Windows = () => Promise<string[] | null>

// The reader choices of a screen. Each default is the Bridge behaviour.
export interface ReaderOptions {
  mirrors?: boolean // read a remote route from its mirror (default true). False skips remote routes.
  checkIds?: boolean // drop the routes that checkRoutes refuses (default true). False reads every parsed route.
  selfHome?: boolean // read a home with no `data/secondmates.md` as one second-mate home (default false: report it)
}
// The model choices of a screen. Each default is the Bridge behaviour.
export interface CrewOptions {
  workerKinds?: readonly string[] // the meta kinds that make a worker (default ship, scout and worker)
  remoteDecks?: boolean // build a remote deck from its mirror (default true). False gives an idle mate with no workers and no messages.
  checkIds?: boolean // drop the routes that checkRoutes refuses (default true)
  messageCap?: number // the most messages the crew carries (default MESSAGE_CAP)
}
