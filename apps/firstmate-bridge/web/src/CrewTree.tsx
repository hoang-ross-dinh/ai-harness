// The crew tree of the demo page: each agent is two lines (name and state, then what it is doing) with its age on the right.
// A second mate and a worker are rounded boxes. The second mates hang off one grey lane under the firstmate, and the workers off a lane
// in the colour of their mate. Each box joins its lane with a straight branch (a T), and the last box of a list with a rounded corner (an L).
import { theme, Tooltip, Typography } from 'antd'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Crew, Station } from '../../server/crew/types'
import { ChevronIcon } from './icons'
import { blinkStyle, staticView, type MotionView } from './motion'
import { MONO, identityOf, type Preset } from './theme'
import { relativeText } from './time'
import { useReducedMotion } from './useMotion'
import { FIRSTMATE_MARK, LINK_MARK, STATE_MARKS, STATE_WORDS, groupWorkers, linkText, markOf, statsText, workerStats, workersWord, type Mark } from './view'

// Fixed line heights, so a changed report never changes the height of a row and the page does not jump.
const LINE = 22
const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }
const list: CSSProperties = { listStyle: 'none', margin: 0, padding: 0 }
export const toneColour = (p: Preset, m: Mark): string | undefined => (m.tone === 'text' ? undefined : p.hues[m.tone])

// How a boxed row looks and joins its lane. The lane runs 19 px left of the box, so the branch is as long as that gap.
interface BoxStyle {
  border: string
  background: string
  lane: string // the colour of the branch, which is the colour of the lane
  last: boolean // the last box of its list ends the lane with a rounded corner
  through: boolean // the lane runs on past this box (a worker that is not the last one)
}
const BOX_PAD_Y = 3
const BRANCH_Y = BOX_PAD_Y + LINE / 2 // the middle of the first line, from the top edge inside the border
const LANE_GAP = 19

interface RowProps {
  s: Station
  mark: Mark
  now: number
  preset: Preset
  motion: MotionView
  nameColour?: string
  box?: BoxStyle // draws the row as a rounded box that joins its lane
  toggle?: { open: boolean; onToggle: () => void }
  // Replaces the activity line, so a collapsed second mate keeps the height of its row.
  summary?: ReactNode
  bold?: boolean
  // The text of a lost link to a remote deck. It adds the link mark before the name and takes the place of the state word.
  link?: string
  // The host of a remote mate, as written in its route. The row draws a cloud icon and a tag with it right after the name, and a lost link keeps them.
  host?: string
  // The row shows its last known state in a dim style, because the link to its deck is lost and the state may be old.
  dim?: boolean
}

// How far a deck's worker list sits right of its mate row, so the lane and the worker names read clearly deeper than the mate.
export const WORKER_INDENT = 28

// The wash that shows a changed state. A boxed row washes its whole rounded box with an inset shadow, which follows the radius.
// An unboxed row (the firstmate) washes its background. Both fade out, and the mark pops once.
export const WASH_MS = 1600
export function washFrames(colour: string, boxed: boolean): Keyframe[] {
  const on = `color-mix(in srgb, ${colour} 24%, transparent)`
  return boxed ? [{ boxShadow: `inset 0 0 0 200px ${on}` }, { boxShadow: 'inset 0 0 0 200px transparent' }] : [{ background: on }, { background: 'transparent' }]
}

function StationRow({ s, mark, now, preset, motion, nameColour, box, toggle, summary, bold, link, dim, host }: RowProps) {
  const { token } = theme.useToken()
  const look = motion.look(s.id)
  const row = useRef<HTMLDivElement>(null)
  const markEl = useRef<HTMLSpanElement>(null)
  const was = useRef(s.state)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (was.current === s.state) return
    was.current = s.state
    if (reduced || !row.current?.animate) return
    row.current.animate(washFrames(token.colorPrimary, !!box), { duration: WASH_MS, easing: 'ease-out' })
    markEl.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.55)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.34,1.56,.64,1)' })
  }, [s.state]) // eslint-disable-line react-hooks/exhaustive-deps -- only a changed state washes
  const loud = s.state === 'waiting' || s.state === 'stopped' // the captain must see these two
  return (
    <div ref={row} data-station={s.id} data-state={s.state} data-box={box ? '' : undefined} data-dim={dim ? '' : undefined} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 8, opacity: dim ? 0.55 : undefined, ...(box ? { boxSizing: 'border-box', padding: `${BOX_PAD_Y}px 10px`, margin: '4px 0', border: `1px solid ${box.border}`, borderRadius: 10, background: box.background } : { padding: '4px 0' }) }}>
      {box && (box.last ? <span aria-hidden data-corner style={{ position: 'absolute', left: -LANE_GAP, top: -5, width: LANE_GAP + 1, height: BRANCH_Y + 6, boxSizing: 'border-box', borderLeft: `1px solid ${box.lane}`, borderBottom: `1px solid ${box.lane}`, borderBottomLeftRadius: 8, pointerEvents: 'none' }} /> : <span aria-hidden data-branch-line style={{ position: 'absolute', left: -LANE_GAP, top: BRANCH_Y, width: LANE_GAP, borderTop: `1px solid ${box.lane}`, pointerEvents: 'none' }} />)}
      {box?.through && <span aria-hidden data-lane-through style={{ position: 'absolute', left: -LANE_GAP, top: -5, bottom: -5, borderLeft: `1px solid ${box.lane}`, pointerEvents: 'none' }} />}
      {toggle ? (
        <button type="button" aria-expanded={toggle.open} aria-label={`${toggle.open ? 'Hide' : 'Show'} the workers of ${s.name}`} onClick={toggle.onToggle} style={{ all: 'unset', cursor: 'pointer', height: LINE, display: 'flex', alignItems: 'center', color: token.colorTextSecondary, borderRadius: 4 }}>
          <ChevronIcon open={toggle.open} />
        </button>
      ) : null}
      <Tooltip title={mark.tip}>
        <span ref={markEl} data-mark={s.id} style={{ color: toneColour(preset, mark), fontFamily: MONO, lineHeight: `${LINE}px`, width: '1.2em', textAlign: 'center', flex: 'none', cursor: 'default' }} role="img" aria-label={mark.label}>
          {mark.glyph}
        </span>
      </Tooltip>
      <div style={{ flex: 1, minWidth: 0, fontFamily: MONO, fontSize: 13 }}>
        <div style={{ display: 'flex', gap: 8, lineHeight: `${LINE}px`, minWidth: 0 }}>
          {link !== undefined && (
            <span data-link-mark role="img" aria-label="link lost" style={{ flex: 'none', color: preset.hues.stopped }}>
              {LINK_MARK}
            </span>
          )}
          <span style={{ ...cut, fontWeight: bold ? 700 : 600, color: nameColour, ...blinkStyle(look, preset, { colour: nameColour, surface: { background: box?.background ?? token.colorBgContainer, color: token.colorText } }) }} title={s.id} data-blink={look ? look.style : undefined}>
            {s.name}
          </span>
          {host !== undefined && (
            <>
              <span data-remote-icon role="img" aria-label={`remote mate on ${host}`} title={`remote mate on ${host}`} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', color: token.colorTextTertiary }}>
                <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.78A6 6 0 0 0 4.5 12.5 3.5 3.5 0 0 0 6.5 19z" />
                </svg>
              </span>
              {host !== '' && (
                <span data-remote-host style={{ flex: 'none', fontSize: 11, lineHeight: '16px', padding: '0 6px', border: `1px solid ${token.colorBorder}`, borderRadius: 4, color: token.colorTextSecondary, background: token.colorFillQuaternary, whiteSpace: 'nowrap', alignSelf: 'center' }}>
                  {host}
                </span>
              )}
            </>
          )}
          {link === undefined ? (
            <span style={{ flex: 'none', color: loud ? preset.hues[s.state === 'waiting' ? 'waiting' : 'stopped'] : token.colorTextSecondary, fontWeight: loud ? 600 : 400 }}>{STATE_WORDS[s.state]}</span>
          ) : (
            // The state word gives way to the link text, so the line reads `⚠ <name>  link lost <age> (<reason>)`. The mark in front of the name still shows the state.
            <span data-link-text style={{ ...cut, color: preset.hues.stopped, fontWeight: 600 }} title={link}>
              {link}
            </span>
          )}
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
  const view = motion ?? staticView()
  const panel = token.colorBgElevated
  return (
    <ul aria-label="crew" style={{ ...list, paddingLeft: 14 }}>
      <li>
        <StationRow s={crew.firstmate} mark={{ ...FIRSTMATE_MARK, tone: crew.firstmate.state === 'working' ? 'working' : 'idle' }} now={now} preset={preset} motion={view} bold />
        {/* The decks hang off one grey lane under the firstmate, and each worker off the lane of its deck. The flights run on these two lanes. */}
        <ul data-trunk style={{ ...list, margin: '2px 0 0 7px' }}>
          {crew.decks.map((d, i) => {
            const identity = identityOf(preset, i) ?? preset.hues.lane
            const { shown, hidden } = groupWorkers(d.workers, collapse)
            const open = !closed.has(d.mate.id)
            const lost = linkText(d.link, now) ?? undefined // a remote deck with no link shows its last state, dim
            const lastDeck = i === crew.decks.length - 1
            const mate: BoxStyle = { border: identity, background: `color-mix(in srgb, ${identity} 8%, ${panel})`, lane: preset.hues.lane, last: lastDeck, through: false }
            return (
              <li key={d.mate.id} data-deck={d.mate.id} style={{ position: 'relative', display: 'flow-root', paddingLeft: LANE_GAP - 1 }}>
                {!lastDeck && <span aria-hidden data-lane-through style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderLeft: `1px solid ${preset.hues.lane}`, pointerEvents: 'none' }} />}
                <StationRow s={d.mate} mark={markOf(d.mate)} now={now} preset={preset} motion={view} nameColour={identityOf(preset, i)} box={mate} link={lost} host={d.remote ? (d.mate.host ?? '') : undefined} toggle={{ open, onToggle: () => onToggle(d.mate.id) }} summary={open ? undefined : <WorkerStatsLine workers={d.workers} preset={preset} />} bold />
                {open && (
                  <ul data-branch={d.mate.id} style={{ ...list, display: 'flow-root', margin: `0 0 6px ${WORKER_INDENT}px` }}>
                    {shown.map((w, j) => (
                      <li key={w.id} style={{ marginLeft: LANE_GAP - 1 }}>
                        <StationRow s={w} mark={markOf(w)} now={now} preset={preset} motion={view} dim={lost !== undefined} box={{ border: token.colorBorder, background: panel, lane: identity, last: j === shown.length - 1, through: j < shown.length - 1 }} />
                      </li>
                    ))}
                    {hidden > 0 && (
                      <li data-hidden={d.mate.id} style={{ padding: '4px 0 4px 6px', marginLeft: LANE_GAP - 1, fontFamily: MONO, fontSize: 13, color: token.colorTextSecondary }}>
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
