// The crew map: the firstmate, each second mate as a deck and each worker under its deck.
import type { CSSProperties } from 'react'
import type { Crew, Station } from '../../server/crew/types'
import { relativeText } from './time'
import { blinkStyle, rowIds, staticView, type MotionView } from './motion'
import { DEFAULT_PRESET, PRESETS, SURFACE_COLOURS, identityOf, type Preset } from './theme'
import { FIRSTMATE_MARK, groupWorkers, markOf, type Mark } from './view'

const row: CSSProperties = { display: 'grid', gridTemplateColumns: '1em 1.5em minmax(8em, 16em) 4em 1fr', gap: 8, alignItems: 'baseline', padding: '2px 0' }
// A report is cut to the width of its cell. The full text is the `title`, which the browser shows when the pointer rests on it.
const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }

// `text` is no hue: the mark keeps the colour of the surrounding text.
export const toneColour = (p: Preset, m: Mark): string | undefined => (m.tone === 'text' ? undefined : p.hues[m.tone])

function StationRow({ s, mark, now, preset, motion, lane, nameColour, indent }: { s: Station; mark: Mark; now: number; preset: Preset; motion: MotionView; lane: number; nameColour?: string; indent?: boolean }) {
  const cell = motion.lane(lane)
  const look = motion.look(s.id)
  return (
    <div style={row} data-state={s.state} data-station={s.id}>
      <span style={{ color: cell.colour, textAlign: 'center' }} data-lane={lane} aria-hidden>
        {cell.glyph}
      </span>
      <span style={{ color: toneColour(preset, mark) }} title={mark.label} aria-label={mark.label}>
        {mark.glyph}
      </span>
      <span style={{ ...cut, paddingLeft: indent ? 16 : 0, fontWeight: indent ? 400 : 600, color: nameColour, ...blinkStyle(look, preset, { colour: nameColour, surface: SURFACE_COLOURS }) }} title={s.id} data-blink={look ? look.style : undefined}>
        {s.name}
      </span>
      <span style={{ opacity: 0.65 }}>{s.lastAt === null ? '' : relativeText(s.lastAt, now)}</span>
      <span style={cut} title={s.last || undefined}>
        {s.last}
      </span>
    </div>
  )
}

export function CrewMap({ crew, now, collapse, preset = PRESETS[DEFAULT_PRESET], motion }: { crew: Crew; now: number; collapse: boolean; preset?: Preset; motion?: MotionView }) {
  const view = motion ?? staticView(preset)
  const rows = rowIds(crew, collapse)
  return (
    <div role="tree" aria-label="crew">
      <StationRow s={crew.firstmate} mark={{ ...FIRSTMATE_MARK, tone: crew.firstmate.state === 'working' ? 'working' : 'idle' }} now={now} preset={preset} motion={view} lane={0} />
      {crew.decks.map((d, i) => {
        const identity = identityOf(preset, i)
        const { shown, hidden } = groupWorkers(d.workers, collapse)
        return (
          <div key={d.mate.id} style={{ marginTop: 8 }} data-deck={d.mate.id}>
            <StationRow s={d.mate} mark={markOf(d.mate)} now={now} preset={preset} motion={view} lane={rows.indexOf(d.mate.id)} nameColour={identity} />
            <div data-branch={d.mate.id} style={{ marginLeft: 8, borderLeft: `1px solid ${identity ?? preset.hues.lane}` }}>
              {shown.map((w) => (
                <StationRow key={w.id} s={w} mark={markOf(w)} now={now} preset={preset} motion={view} lane={rows.indexOf(w.id)} indent />
              ))}
            </div>
            {hidden > 0 && <div style={{ paddingLeft: 24, opacity: 0.65 }} data-hidden={d.mate.id}>{`+${hidden} idle/done`}</div>}
          </div>
        )
      })}
    </div>
  )
}
