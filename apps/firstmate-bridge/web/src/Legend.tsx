// The legend: every symbol the page uses, with its meaning. It reads the same tables as the map, so it cannot drift from them.
// It lists the same symbols as the Quarterdeck legend: the marks, the arrows, the flights, the junction, the lane and the name colour.
import { toneColour } from './CrewMap'
import { DOT, LANE_GLYPH, TRAIL, mixHex } from './motion'
import { DEFAULT_PRESET, MONO, PRESETS, identityOf, type Preset } from './theme'
import { FIRSTMATE_MARK, STATE_MARKS, type Mark } from './view'

const ROWS: Mark[] = [
  FIRSTMATE_MARK,
  STATE_MARKS.working,
  STATE_MARKS.idle,
  STATE_MARKS.waiting,
  STATE_MARKS.stopped,
  STATE_MARKS.finished,
  { glyph: '▼', label: 'instruction (messages)', tone: 'down' },
  { glyph: '▲', label: 'report (messages)', tone: 'up' },
]

// A flight is a dot with a fading trail, drawn on the lane in the colour of its direction.
const trail = (preset: Preset, dir: 'down' | 'up') => DOT.slice(0, TRAIL + 1).map((glyph, t) => ({ glyph, colour: mixHex(preset.hues[dir], preset.hues.lane, 1 - t / (TRAIL + 1)) }))

// The mark column is as wide for every row, so the meanings line up.
const MARK_COLUMN = '4.5em'
const Marks = ({ colour, children }: { colour?: string; children: string }) => <span style={{ color: colour, display: 'inline-block', width: MARK_COLUMN }}>{children}</span>

// `heading` is false where a section header of its own sits above the legend, as in the Settings drawer.
export function Legend({ preset = PRESETS[DEFAULT_PRESET], heading = true }: { preset?: Preset; heading?: boolean }) {
  const identity = identityOf(preset, 0)
  return (
    <section aria-label="legend" style={{ marginTop: heading ? 24 : 0, fontFamily: MONO, fontSize: 13, lineHeight: '24px' }}>
      {heading && <div style={{ opacity: 0.65, borderBottom: '1px solid currentColor', marginBottom: 4 }}>legend</div>}
      {ROWS.map((r) => (
        <div key={r.glyph} data-legend={r.glyph}>
          <Marks colour={toneColour(preset, r)}>{r.glyph}</Marks>
          {r.label}
        </div>
      ))}
      {(['down', 'up'] as const).map((dir) => (
        <div key={dir} data-legend={`flight-${dir}`}>
          <span style={{ display: 'inline-block', width: MARK_COLUMN }}>
            {trail(preset, dir).map((d) => (
              <span key={d.glyph} style={{ color: d.colour }}>
                {d.glyph}
              </span>
            ))}
          </span>
          {dir === 'down' ? 'instruction, moving down' : 'report, moving up'}
        </div>
      ))}
      <div data-legend="junction">
        <Marks colour={identity ?? preset.hues.lane}>┬─</Marks>
        second mate junction
      </div>
      <div data-legend="lane">
        <Marks colour={preset.hues.lane}>{LANE_GLYPH}</Marks>
        lane
      </div>
      <div data-legend="name-colour">
        <span style={{ color: identity, display: 'inline-block', width: MARK_COLUMN, fontWeight: 600 }}>alpha</span>
        {identity ? 'name colour = its deck' : 'no colour of its own here'}
      </div>
    </section>
  )
}
