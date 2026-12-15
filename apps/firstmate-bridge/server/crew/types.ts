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
  // Time of the last report, in ms. The page turns it into an age. The model carries no age text,
  // because text that changes with the clock would make an idle fleet look changed at every poll.
  lastAt: number | null
  last: string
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
export interface Deck {
  mate: Station
  workers: Station[]
  lastAt: number | null
  remote?: true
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
}
export interface StatusLine {
  state: string
  key: string | null
  at: number | null
  text: string
}
export interface InboxMessage {
  at: number | null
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
// What buildCrew reads. A home or a part of a home may be missing when it was never readable.
export interface CrewInput {
  secondmates?: string
  windows?: string[] | null
  homes?: Record<string, Partial<HomeRecords>>
}
