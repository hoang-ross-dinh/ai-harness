// The crew tree of the demo page: each agent is two lines (name and state, then what it is doing) with its age on the right.
// A worker hangs off the connector line of its second mate, in the identity colour of that mate.
import { theme, Tooltip, Typography } from 'antd'
import type { CSSProperties, ReactNode } from 'react'
import type { Crew, Station } from '../../server/crew/types'
import { ChevronIcon } from './icons'
import { LANE_GLYPH, blinkStyle, rowIds, staticView, type MotionView } from './motion'
import { MONO, identityOf, type Preset } from './theme'
import { relativeText } from './time'
import { FIRSTMATE_MARK, STATE_MARKS, STATE_WORDS, groupWorkers, markOf, statsText, workerStats, workersWord, type Mark } from './view'

// Fixed line heights, so a changed report never changes the height of a row and the page does not jump.
const LINE = 22
const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }
const list: CSSProperties = { listStyle: 'none', margin: 0, padding: 0 }
export const toneColour = (p: Preset, m: Mark): string | undefined => (m.tone === 'text' ? undefined : p.hues[m.tone])

interface RowProps {
  s: Station
  mark: Mark
  now: number
  preset: Preset
  motion: MotionView
  lane: number
  nameColour?: string
  connector?: string // the colour of the tick that joins the row to its connector line
  laneX: number // where the flight glyph sits: on the connector line of the row, or in the gutter of the firstmate
  toggle?: { open: boolean; onToggle: () => void }
  // Replaces the activity line, so a collapsed second mate keeps the height of its row.
  summary?: ReactNode
  bold?: boolean
}

// How far a deck's worker list sits right of its mate row, so the lane and the worker names read clearly deeper than the mate.
export const WORKER_INDENT = 28

function StationRow({ s, mark, now, preset, motion, lane, laneX, nameColour, connector, toggle, summary, bold }: RowProps) {
  const { token } = theme.useToken()
  const cell = motion.lane(lane)
  const look = motion.look(s.id)
  const loud = s.state === 'waiting' || s.state === 'stopped' // the captain must see these two
  return (
    <div data-station={s.id} data-state={s.state} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 8, padding: '4px 0' }}>
      {/* The lane shows a message in flight and is blank at rest, so the demo page keeps the flights of the pane.
          It is out of the flow, so a flight never moves the text of a row. */}
      <span data-lane={lane} aria-hidden style={{ position: 'absolute', left: laneX, top: 4, width: '1.2em', marginLeft: '-0.6em', textAlign: 'center', fontFamily: MONO, lineHeight: `${LINE}px`, color: cell.colour }}>
        {cell.glyph === LANE_GLYPH ? '' : cell.glyph}
      </span>
      {connector && <span aria-hidden style={{ width: 14, height: 1, background: connector, marginTop: LINE / 2 + 4, marginInlineEnd: -2, flex: 'none' }} />}
      {toggle ? (
        <button type="button" aria-expanded={toggle.open} aria-label={`${toggle.open ? 'Hide' : 'Show'} the workers of ${s.name}`} onClick={toggle.onToggle} style={{ all: 'unset', cursor: 'pointer', height: LINE, display: 'flex', alignItems: 'center', color: token.colorTextSecondary, borderRadius: 4 }}>
          <ChevronIcon open={toggle.open} />
        </button>
      ) : null}
      <Tooltip title={mark.tip}>
        <span style={{ color: toneColour(preset, mark), fontFamily: MONO, lineHeight: `${LINE}px`, width: '1.2em', textAlign: 'center', flex: 'none', cursor: 'default' }} role="img" aria-label={mark.label}>
          {mark.glyph}
        </span>
      </Tooltip>
      <div style={{ flex: 1, minWidth: 0, fontFamily: MONO, fontSize: 13 }}>
        <div style={{ display: 'flex', gap: 8, lineHeight: `${LINE}px`, minWidth: 0 }}>
          <span style={{ ...cut, fontWeight: bold ? 700 : 600, color: nameColour, ...blinkStyle(look, preset, { colour: nameColour, surface: { background: token.colorBgContainer, color: token.colorText } }) }} title={s.id} data-blink={look ? look.style : undefined}>
            {s.name}
          </span>
          <span style={{ flex: 'none', color: loud ? preset.hues[s.state === 'waiting' ? 'waiting' : 'stopped'] : token.colorTextSecondary, fontWeight: loud ? 600 : 400 }}>{STATE_WORDS[s.state]}</span>
        </div>
        <div style={{ ...cut, lineHeight: `${LINE}px`, color: token.colorTextSecondary }} title={summary ? undefined : s.last || undefined}>
          {summary ?? (s.last || ' ')}
        </div>
      </div>
      <span style={{ flex: 'none', minWidth: '4.5em', textAlign: 'right', lineHeight: `${LINE}px`, fontFamily: MONO, fontSize: 13, fontVariantNumeric: 'tabular-nums', color: token.colorTextSecondary }}>{s.lastAt === null ? '' : relativeText(s.lastAt, now)}</span>
    </div>
  )
}

// `6 workers: ● 3 working  ✖ 1 stopped  ✓ 2 done`: the marks are the ones of the legend, and a state with no worker is left out.
export function WorkerStatsLine({ workers, preset }: { workers: Station[]; preset: Preset }) {
  const { total, counts } = workerStats(workers)
  return (
    <span data-stats title={statsText(workers)}>
      {workersWord(total)}
      {counts.length > 0 && ':'}
      {counts.map(({ state, n }) => (
        <span key={state} data-stat={state} style={{ marginInlineStart: 12, whiteSpace: 'nowrap' }}>
          <span aria-hidden style={{ color: toneColour(preset, STATE_MARKS[state]) }}>
            {STATE_MARKS[state].glyph}
          </span>{' '}
          {n} {STATE_WORDS[state]}
        </span>
      ))}
    </span>
  )
}

// `closed` holds the second mates that show only their stats line. The page owns it, so the motion sees the same rows as the map and the
// fold survives a refresh of the crew and a change of the Collapse idle/done switch. It is local to the tab and is not a setting.
export function CrewTree({ crew, now, collapse, preset, motion, closed, onToggle }: { crew: Crew; now: number; collapse: boolean; preset: Preset; motion?: MotionView; closed: ReadonlySet<string>; onToggle: (id: string) => void }) {
  const { token } = theme.useToken()
  const view = motion ?? staticView(preset)
  const rows = rowIds(crew, collapse, closed)
  return (
    <ul aria-label="crew" style={{ ...list, paddingLeft: 14 }}>
      <li>
        <StationRow s={crew.firstmate} mark={{ ...FIRSTMATE_MARK, tone: crew.firstmate.state === 'working' ? 'working' : 'idle' }} now={now} preset={preset} motion={view} lane={0} laneX={-12} bold />
        {/* The decks hang off one line under the firstmate, and each worker off the line of its deck. */}
        <ul style={{ ...list, marginLeft: 9, borderLeft: `1px solid ${preset.hues.lane}` }}>
          {crew.decks.map((d, i) => {
            const identity = identityOf(preset, i) ?? preset.hues.lane
            const { shown, hidden } = groupWorkers(d.workers, collapse)
            const open = !closed.has(d.mate.id)
            return (
              <li key={d.mate.id} data-deck={d.mate.id}>
                <StationRow s={d.mate} mark={markOf(d.mate)} now={now} preset={preset} motion={view} lane={rows.indexOf(d.mate.id)} laneX={-1} nameColour={identityOf(preset, i)} connector={identity} toggle={{ open, onToggle: () => onToggle(d.mate.id) }} summary={open ? undefined : <WorkerStatsLine workers={d.workers} preset={preset} />} bold />
                {open && (
                  <ul data-branch={d.mate.id} style={{ ...list, marginLeft: WORKER_INDENT, borderLeft: `1px solid ${identity}` }}>
                    {shown.map((w) => (
                      <li key={w.id}>
                        <StationRow s={w} mark={markOf(w)} now={now} preset={preset} motion={view} lane={rows.indexOf(w.id)} laneX={-1} connector={identity} />
                      </li>
                    ))}
                    {hidden > 0 && (
                      <li data-hidden={d.mate.id} style={{ padding: '4px 0 4px 16px', fontFamily: MONO, fontSize: 13, color: token.colorTextSecondary }}>
                        <Typography.Text type="secondary">{`+${hidden} idle/done`}</Typography.Text>
                      </li>
                    )}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </li>
    </ul>
  )
}
