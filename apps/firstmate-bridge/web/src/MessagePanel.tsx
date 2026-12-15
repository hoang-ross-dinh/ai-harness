// The messages panel of the demo page: time, arrow (instruction down, report up), sender to receiver, then the text.
import { Divider, theme } from 'antd'
import type { CSSProperties } from 'react'
import type { Message } from '../../server/crew/types'
import { MONO, type Preset } from './theme'
import { timeText, type TimeFormat } from './time'

export const ROW_PX = 28
const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }
const MARK = { down: { glyph: '▼', label: 'instruction' }, up: { glyph: '▲', label: 'report' } } as const

export function MessagePanel({ messages, now, format, rows, preset }: { messages: Message[]; now: number; format: TimeFormat; rows: number; preset: Preset }) {
  const { token } = theme.useToken()
  return (
    <section aria-label="messages" style={{ background: token.colorBgContainer, borderTop: `1px solid ${token.colorBorderSecondary}`, padding: '0 16px 8px', fontFamily: MONO, fontSize: 13 }}>
      <Divider plain style={{ margin: '8px 0', fontFamily: MONO, fontSize: 12, color: token.colorTextSecondary }}>
        messages
      </Divider>
      {/* The box keeps the height of `rows` rows, so a quiet minute does not move the crew map above it. */}
      <div style={{ maxWidth: 960, margin: '0 auto', height: rows * ROW_PX, overflow: 'hidden' }}>
        {messages.slice(0, rows).map((m) => (
          <div key={m.id} data-message={m.id} style={{ display: 'flex', gap: 12, alignItems: 'center', height: ROW_PX }}>
            <span style={{ flex: 'none', minWidth: '4.5em', whiteSpace: 'nowrap', color: token.colorTextSecondary, fontVariantNumeric: 'tabular-nums' }}>{timeText(m.at, now, format)}</span>
            <span style={{ flex: 'none', color: preset.hues[m.dir] }} title={MARK[m.dir].label} role="img" aria-label={MARK[m.dir].label}>
              {MARK[m.dir].glyph}
            </span>
            <span style={{ ...cut, flex: 'none', maxWidth: '45%', fontWeight: 600 }} title={`${m.from} → ${m.to}`}>
              {`${m.from} → ${m.to}`}
            </span>
            <span style={{ ...cut, flex: 1, color: token.colorTextSecondary }} title={m.text}>
              {m.text}
            </span>
          </div>
        ))}
        {messages.length === 0 && <div style={{ color: token.colorTextSecondary }}>no messages</div>}
      </div>
    </section>
  )
}
