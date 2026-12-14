// The messages box: the newest messages with time, sender, receiver and the start of the text.
import type { CSSProperties } from 'react'
import type { Message } from '../../server/crew/types'
import { DEFAULT_PRESET, PRESETS, type Preset } from './theme'
import { timeText, type TimeFormat } from './time'

// Quarterdeck's Box default. The Box setting gives the real count.
export const BOX_ROWS = 5
const DIR_MARK = { down: '▼', up: '▲' } as const

const row: CSSProperties = { display: 'grid', gridTemplateColumns: '5em 1.2em minmax(10em, 24em) 1fr', gap: 8, alignItems: 'baseline', padding: '2px 0' }
const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }

export function MessageBox({ messages, now, format, rows = BOX_ROWS, preset = PRESETS[DEFAULT_PRESET] }: { messages: Message[]; now: number; format: TimeFormat; rows?: number; preset?: Preset }) {
  return (
    <section aria-label="messages" style={{ marginTop: 24 }}>
      <div style={{ opacity: 0.65, borderBottom: '1px solid currentColor', marginBottom: 4 }}>messages</div>
      {messages.slice(0, rows).map((m) => (
        <div key={m.id} style={row} data-message={m.id}>
          <span style={{ opacity: 0.65 }}>{timeText(m.at, now, format)}</span>
          <span style={{ color: preset.hues[m.dir] }} title={m.dir === 'down' ? 'instruction' : 'report'}>{DIR_MARK[m.dir]}</span>
          <span style={cut} title={`${m.from} → ${m.to}`}>{`${m.from} → ${m.to}`}</span>
          <span style={cut} title={m.text}>
            {m.text}
          </span>
        </div>
      ))}
      {messages.length === 0 && <div style={{ opacity: 0.65 }}>no messages</div>}
    </section>
  )
}
