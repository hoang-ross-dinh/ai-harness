// The crew map: the firstmate, each second mate as a deck and each worker under its deck.
import { theme } from 'antd'
import type { CSSProperties } from 'react'
import type { Crew, Station } from '../../server/crew/types'
import { relativeText } from './time'
import { FIRSTMATE_MARK, groupWorkers, markOf, type Mark } from './view'

const row: CSSProperties = { display: 'grid', gridTemplateColumns: '1.5em minmax(8em, 16em) 4em 1fr', gap: 8, alignItems: 'baseline', padding: '2px 0' }
// A report is cut to the width of its cell. The full text is the `title`, which the browser shows when the pointer rests on it.
const cut: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }

function useTone() {
  const { token } = theme.useToken()
  return (m: Mark) => ({ success: token.colorSuccess, warning: token.colorWarning, error: token.colorError, muted: token.colorTextTertiary, text: token.colorText })[m.tone]
}

function StationRow({ s, mark, now, indent }: { s: Station; mark: Mark; now: number; indent?: boolean }) {
  const tone = useTone()
  return (
    <div style={{ ...row, paddingLeft: indent ? 24 : 0 }} data-state={s.state} data-station={s.id}>
      <span style={{ color: tone(mark) }} title={mark.label} aria-label={mark.label}>
        {mark.glyph}
      </span>
      <span style={{ ...cut, fontWeight: indent ? 400 : 600 }} title={s.id}>
        {s.name}
      </span>
      <span style={{ opacity: 0.65 }}>{s.lastAt === null ? '' : relativeText(s.lastAt, now)}</span>
      <span style={cut} title={s.last || undefined}>
        {s.last}
      </span>
    </div>
  )
}

export function CrewMap({ crew, now, collapse }: { crew: Crew; now: number; collapse: boolean }) {
  return (
    <div role="tree" aria-label="crew">
      <StationRow s={crew.firstmate} mark={{ ...FIRSTMATE_MARK, tone: crew.firstmate.state === 'working' ? 'success' : 'muted' }} now={now} />
      {crew.decks.map((d) => {
        const { shown, hidden } = groupWorkers(d.workers, collapse)
        return (
          <div key={d.mate.id} style={{ marginTop: 8 }} data-deck={d.mate.id}>
            <StationRow s={d.mate} mark={markOf(d.mate)} now={now} />
            {shown.map((w) => (
              <StationRow key={w.id} s={w} mark={markOf(w)} now={now} indent />
            ))}
            {hidden > 0 && <div style={{ paddingLeft: 24, opacity: 0.65 }}>{`+${hidden} idle/done`}</div>}
          </div>
        )
      })}
    </div>
  )
}
