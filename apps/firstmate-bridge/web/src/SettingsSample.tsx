// The sample of the Settings drawer: four lines of an invented crew in the chosen preset, with the receiver name of the second mate
// blinking for the chosen blink time, speed and style. It is the Quarterdeck sample (a firstmate, a second mate, a worker and a log
// line), so a change of a setting shows its effect without a real message.
import { theme } from 'antd'
import { useEffect, useState } from 'react'
import type { Settings } from '../../server/settings/choices'
import { BLINK_MS, Blinks, FRAME_MS, blinkStyle } from './motion'
import { MONO, identityOf, type Preset } from './theme'
import { timeText } from './time'
import { useReducedMotion } from './useMotion'
import { FIRSTMATE_MARK, STATE_MARKS, STATE_WORDS, type Mark } from './view'

// The blink runs for the blink time, rests, and starts again, so the person can watch a new choice without waiting for a message.
export const SAMPLE_PAUSE_MS = 1500
const NOW = new Date(2026, 0, 2, 10, 0, 0).getTime() // a fixed instant, so the sample log line is always 42 minutes old
const AT = NOW - 42 * 60 * 1000

// Is the receiver name in its blink `elapsed` ms after the sample started? Same on/off rule as the live blink (`Blinks`).
export function sampleBlinkOn(elapsed: number, blinkMs: number, step: number): boolean {
  const b = new Blinks(blinkMs, step)
  b.start('receiver', 0, 'down')
  return b.phase('receiver', elapsed % (blinkMs + SAMPLE_PAUSE_MS)) !== null
}

function useSampleBlink(blink: Settings['blink'], speed: Settings['speed']): boolean {
  const reduced = useReducedMotion()
  const ms = BLINK_MS[blink]
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    setElapsed(0)
    if (ms === 0 || reduced) return
    const start = Date.now()
    const t = setInterval(() => setElapsed(Date.now() - start), FRAME_MS)
    return () => clearInterval(t)
  }, [ms, speed, reduced])
  return ms > 0 && !reduced && sampleBlinkOn(elapsed, ms, Number(speed))
}

export interface SampleProps {
  preset: Preset
  settings: Pick<Settings, 'preset' | 'time' | 'blink' | 'speed' | 'style'>
}

export function SettingsSample({ preset, settings }: SampleProps) {
  const { token } = theme.useToken()
  const on = useSampleBlink(settings.blink, settings.speed)
  const identity = identityOf(preset, 0)
  const surface = { background: token.colorBgContainer, color: token.colorText }
  const mark = (m: Mark) => (
    <span aria-hidden style={{ color: m.tone === 'text' ? undefined : preset.hues[m.tone], width: '1.2em', textAlign: 'center', flex: 'none' }}>
      {m.glyph}
    </span>
  )
  const line = { display: 'flex', gap: 8, lineHeight: '22px', whiteSpace: 'nowrap' as const }
  const state = (s: keyof typeof STATE_MARKS) => <span style={{ color: token.colorTextSecondary }}>{STATE_WORDS[s]}</span>
  return (
    <div data-sample data-blink-on={on || undefined}>
      <div data-sample-title style={{ fontSize: 12, color: token.colorTextSecondary, marginBottom: 8 }}>
        {`${settings.preset} · blink ${settings.blink} · ${settings.speed} ms · ${settings.style}`}
      </div>
      <div style={{ fontFamily: MONO, fontSize: 13, padding: '8px 12px', borderRadius: token.borderRadius, background: token.colorFillQuaternary, border: `1px solid ${token.colorBorderSecondary}`, overflow: 'hidden' }}>
        <div style={line}>
          {mark({ ...FIRSTMATE_MARK, tone: 'working' })}
          <b>firstmate</b>
          {state('working')}
        </div>
        <div style={{ ...line, paddingLeft: 16 }}>
          {mark(STATE_MARKS.working)}
          <b data-sample-name style={{ color: identity, ...(on ? blinkStyle({ style: settings.style, dir: 'down' }, preset, { colour: identity, surface }) : {}) }}>
            alpha-mate
          </b>
          {state('working')}
        </div>
        <div style={{ ...line, paddingLeft: 32 }}>
          {mark(STATE_MARKS.waiting)}
          <b>alpha-worker-1</b>
          {state('waiting')}
        </div>
        <div style={{ ...line, marginTop: 4 }}>
          <span style={{ color: token.colorTextSecondary, width: '3em', flex: 'none', fontVariantNumeric: 'tabular-nums' }}>{timeText(AT, NOW, settings.time)}</span>
          <span style={{ color: preset.hues.down }}>▼</span>
          <b>firstmate → alpha-mate</b>
          <span style={{ color: token.colorTextSecondary }}>new task</span>
        </div>
      </div>
    </div>
  )
}
