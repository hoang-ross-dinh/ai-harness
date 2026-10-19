// Shared shapes of the quarterdeck. Types only: every import of this file is `import type`, so nothing here exists at run time.

export type State = 'working' | 'idle' | 'waiting' | 'stopped'
export type Role = 'fm' | 'sm' | 'w'
export type Dir = 'down' | 'up'
export type Mode = 'collapse' | 'cap'
export type Kind = 'secondmate' | 'ship' | 'scout'
export type BlinkStyle = 'reverse' | 'pulse' | 'bold' | 'dim'
type Rec = Record<string, string>

// The crew view model, built by model/crew from the raw records.
export interface Station { id: string; kind?: Kind; name: string; state: State; open?: boolean; reason?: 'permission' | 'decision' | null; age: string; last: string }
export interface Message { id: string; at: number; from: string; to: string; fromRole: Role; toRole: Role; dir: Dir; text: string }
export type LogMessage = Pick<Message, 'at' | 'dir' | 'from' | 'to' | 'fromRole' | 'toRole' | 'text'> // what a log row reads of a message
export interface Deck { mate: Station; workers: Station[]; lastAt?: number | null; remote?: true }
export interface Crew { firstmate: Station; decks: Deck[]; messages: Message[] }

// What the parsers of model/parse return.
export interface Route { id: string; summary: string; home: string; remote: boolean }
export interface StatusLine { state: string; key: string | null; at: number | null; text: string }
export interface InboxMessage { schema: string; at: number | null; body: string; firstLine: string }
export interface BusyRecord { state: 'busy' | 'idle' | 'unknown'; event: string; ts: number }
export interface Attention { at: number; message: string }

// The raw records a data source reads.
export interface HomeRecords { meta: Rec; status: Rec; busy: Rec; attention: Rec; inbox: Record<string, Rec> }
export interface RawRecords { secondmates: string; windows: string[] | null; homes: Record<string, HomeRecords> }
// What buildCrew reads: the raw records, where a home may lack a part (a record that was never read).
export interface CrewInput { secondmates?: string; windows?: string[] | null; homes?: Record<string, Partial<HomeRecords>> }
export interface DataSource { read(): Promise<RawRecords | null>; mode?: Mode }

// The demo scenario: a roster and events by second. Which fields an event has says what it is (see data/scenario).
export interface ScenarioEvent { t: number; id?: string; to?: string; text?: string; state?: 'working' | 'idle' | 'waiting' | 'resolved'; busy?: boolean; window?: boolean; deck?: string; minutes?: number; mode?: Mode }
export interface Scenario { name: string; decks: Record<string, string[]>; length: number; events: ScenarioEvent[] }

// Drawing.
export interface Rgb { text: string; rgb: number }
export interface Theme { label: string; working: Rgb; idle: Rgb; waiting: Rgb; stopped: Rgb; down: Rgb; up: Rgb; lane: Rgb; identity: Rgb[]; noPulse?: true }
export type Cell = readonly [row: number, col: number]
export interface FlightPath { key: 'lanes'; id: string; rows: number; cells: Cell[] }
export type Line = { kind: 'mate'; a: Station } | { kind: 'worker'; a: Station } | { kind: 'more'; text: string }
// The `+N more` line of the map cut by the dock: its text, and whether it ends in `◆` (a hidden agent waits for the captain).
export interface MoreLine { text: string; waiting: boolean }
// How the rows of the pane are shared: the box height (its message rows and the rule) and the blank rows between the map and the box.
export interface DockRows { box: number; blanks: number }
export interface PlanDeck { deck: Deck; collapsed: boolean; lines: Line[]; text?: string; workers?: Station[]; mateRow?: number }
// What the flights and the drawing ask of the lane graph of a plan (view/lanes LaneGraph implements it).
export interface LaneRoutes {
  route(msg: Pick<Message, 'dir' | 'from' | 'to'>): { id: string; cells: Cell[] } | null
  colours(theme: Theme): number[][]
}
export interface Plan { lanes: string[]; gutter: number; decks: PlanDeck[]; graph: LaneRoutes | null; more: MoreLine | null; dock: DockRows }
export type BlinkLook = false | { style: BlinkStyle; dir: Dir }
export type Reversed = BlinkLook
export type Props = Record<string, unknown>
// The element table the drawing classes take: the host's Box, Text and Raster, or a plain stand-in in the tests.
export interface Ui { Box(p: Props): unknown; Text(p: Props): unknown; Raster(p: Props): unknown }
// The element table of the settings pane: the drawing table and the Button.
export interface SettingsUi extends Ui { Button(p: Props): unknown }
export interface View {
  crew: Crew
  log: Message[]
  now: number
  mode?: Mode
  theme?: Theme
  time?: string // the Time setting name
  rows?: number // the rows the host gives the pane (absent: no dock)
  box?: number // the message rows of the messages box (the rule is extra)
  plan?: Plan // the plan the flights walk: the drawing uses it, so a flight and a lane never disagree (absent: the pane plans from rows and box)
  cols?: number
  paint?: (key: string, rows: string[], colours: number[][]) => string
  reversed?: (id: string) => Reversed
}

// The slice of the host `$` that the reader uses. A small structural type, so a test fake satisfies it without a cast.
export interface ReaderHost {
  fs: { exists(p: string): Promise<boolean>; read(p: string): Promise<string>; list(d: string): Promise<{ name: string; kind: string }[]> }
  process: { run(argv: string[], o: { timeoutMs: number }): Promise<{ exitCode: number; stdout: string }> }
}

// `Uint8Array#toBase64` is not in the es2023 lib that the host checker config uses.
declare global {
  interface Uint8Array {
    toBase64(): string
  }
}

// A clock timer of the host: the mod only cancels it.
export interface Timer { cancel(): void }
