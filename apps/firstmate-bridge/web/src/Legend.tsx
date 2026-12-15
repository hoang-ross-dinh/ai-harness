// The legend: every symbol the page uses, with its meaning. It reads the same tables as the map, so it cannot drift from them.
import { theme } from 'antd'
import { FIRSTMATE_MARK, STATE_MARKS, type Mark } from './view'

const ROWS: Mark[] = [
  FIRSTMATE_MARK,
  STATE_MARKS.working,
  STATE_MARKS.idle,
  STATE_MARKS.waiting,
  STATE_MARKS.stopped,
  STATE_MARKS.finished,
  { glyph: '▼', label: 'instruction (messages)', tone: 'text' },
  { glyph: '▲', label: 'report (messages)', tone: 'text' },
]

export function Legend() {
  const { token } = theme.useToken()
  const colour = { success: token.colorSuccess, warning: token.colorWarning, error: token.colorError, muted: token.colorTextTertiary, text: token.colorText }
  return (
    <section aria-label="legend" style={{ marginTop: 24 }}>
      <div style={{ opacity: 0.65, borderBottom: '1px solid currentColor', marginBottom: 4 }}>legend</div>
      {ROWS.map((r) => (
        <div key={r.glyph} data-legend={r.glyph}>
          <span style={{ color: colour[r.tone], display: 'inline-block', width: '1.5em' }}>{r.glyph}</span>
          {r.label}
        </div>
      ))}
    </section>
  )
}
