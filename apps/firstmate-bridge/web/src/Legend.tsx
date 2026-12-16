// The legend: every symbol the page uses, with its meaning. It reads the same tables as the map, so it cannot drift from them.
// It lists the same symbols as the Quarterdeck legend: the marks, the arrows, the flights, the junction, the lane and the name colour.
import { Button, Popover } from 'antd'
import { useRef, useState, type Ref } from 'react'
import { toneColour } from './CrewTree'
import { HelpIcon } from './icons'
import { DOT, LANE_GLYPH, TRAIL, mixHex } from './motion'
import { DEFAULT_PRESET, MONO, PRESETS, identityOf, type Preset } from './theme'
import { useEscape } from './useEscape'
import { FIRSTMATE_MARK, LINK_MARK, STATE_MARKS, type Mark } from './view'

const ROWS: Mark[] = [
  FIRSTMATE_MARK,
  STATE_MARKS.working,
  STATE_MARKS.idle,
  STATE_MARKS.waiting,
  STATE_MARKS.stopped,
  STATE_MARKS.finished,
  { glyph: LINK_MARK, label: 'link to a remote deck lost', tip: 'link lost', tone: 'stopped' },
  { glyph: '▼', label: 'instruction (messages)', tip: 'instruction', tone: 'down' },
  { glyph: '▲', label: 'report (messages)', tip: 'report', tone: 'up' },
]

// A flight is a dot with a fading trail, drawn on the lane in the colour of its direction.
const trail = (preset: Preset, dir: 'down' | 'up') => DOT.slice(0, TRAIL + 1).map((glyph, t) => ({ glyph, colour: mixHex(preset.hues[dir], preset.hues.lane, 1 - t / (TRAIL + 1)) }))

// The mark column is as wide for every row, so the meanings line up.
const MARK_COLUMN = '4.5em'
const Marks = ({ colour, children }: { colour?: string; children: string }) => <span style={{ color: colour, display: 'inline-block', width: MARK_COLUMN }}>{children}</span>

export function Legend({ preset = PRESETS[DEFAULT_PRESET] }: { preset?: Preset }) {
  const identity = identityOf(preset, 0)
  return (
    <section aria-label="legend" style={{ fontFamily: MONO, fontSize: 13, lineHeight: '24px' }}>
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

export const LEGEND_LABEL = 'Legend: what the symbols mean'

// The "?" button of the crew card. Click, Enter or Space opens the legend. Esc closes it and gives the focus back to the button.
// `open` is a prop of the inner part, so a test can draw the open state without a browser.
export function LegendToggle({ open, preset, onOpenChange, buttonRef }: { open: boolean; preset: Preset; onOpenChange: (open: boolean) => void; buttonRef?: Ref<HTMLButtonElement> }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange} trigger="click" placement="bottomRight" title="Legend" content={<Legend preset={preset} />}>
      <Button ref={buttonRef} icon={<HelpIcon />} aria-label={LEGEND_LABEL} aria-expanded={open} aria-haspopup="dialog" />
    </Popover>
  )
}

export function LegendButton({ preset }: { preset: Preset }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  useEscape(
    open,
    () => {
      setOpen(false)
      ref.current?.focus()
    },
    true,
  )
  return <LegendToggle open={open} preset={preset} onOpenChange={setOpen} buttonRef={ref} />
}
