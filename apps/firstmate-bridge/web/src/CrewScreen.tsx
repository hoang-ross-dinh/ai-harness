// The crew screen: the shell, the crew card with its legend button and the messages panel. The demo route draws it from an invented
// crew and the live route from the crew stream, so both get the same shell, panel, legend and fold from one place.
import { useQueryClient } from '@tanstack/react-query'
import { Card, ConfigProvider, Divider, Empty, Flex, Switch, Tag, Typography, theme } from 'antd'
import { useEffect, useState, type ReactNode } from 'react'
import type { Crew } from '../../server/crew/types'
import { CrewTree } from './CrewTree'
import { LegendButton } from './Legend'
import { MessagePanel } from './MessagePanel'
import { Shell, type Connection } from './Shell'
import { saveSettings, useSettings } from './settings'
import { MONO, boxRows, presetFor, presetOf, themeFor } from './theme'
import { Flights } from './Flights'
import { viewOf } from './motion'
import { useFold } from './useFold'
import { useMode } from './useMode'
import { useMotion } from './useMotion'
import { useNow } from './useNow'
import { COUNTER_STATES, STATE_MARKS, STATE_WORDS, countByState } from './view'

// The shown crew, its clock and its update time freeze together while paused. The crew keeps playing underneath.
function usePause(crew: Crew | undefined, now: number) {
  const [paused, setPaused] = useState(false)
  const [updated, setUpdated] = useState(Date.now)
  const [frozen, setFrozen] = useState<{ crew: Crew | undefined; now: number; updated: number }>()
  useEffect(() => setUpdated(Date.now()), [crew])
  // The snapshot is taken at the click only, so the effect depends on `paused` alone.
  useEffect(() => setFrozen(paused ? { crew, now, updated } : undefined), [paused])
  return { paused, toggle: () => setPaused((p) => !p), shown: frozen ?? { crew, now, updated } }
}

export interface CrewScreenProps {
  crew: Crew | undefined
  host: string
  connection: Connection
  other: { href: string; label: string }
  // Which second mates start folded to their stats line, asked once when the first crew arrives.
  seedFold: (crew: Crew) => Iterable<string>
  // What the card shows while there is no crew: a spinner, an error or a note.
  empty?: ReactNode
  settingsOpen?: boolean
}

function Screen({ crew, host, connection, other, seedFold, empty, settingsOpen, mode, onMode }: CrewScreenProps & { mode: ReturnType<typeof useMode>[0]; onMode: ReturnType<typeof useMode>[1] }) {
  const qc = useQueryClient()
  const { token } = theme.useToken()
  const settings = useSettings()
  const collapse = settings.mode === 'collapse'
  const preset = presetFor(presetOf(settings.preset), mode)
  const ticking = useNow()
  const { paused, toggle, shown } = usePause(crew, ticking)
  const fold = useFold(shown.crew, seedFold)
  const animator = useMotion(shown.crew, collapse, { blink: settings.blink, speed: settings.speed }, fold.closed)
  const counts = shown.crew ? countByState(shown.crew) : undefined
  return (
    <Shell
      host={host}
      connection={connection}
      updated={shown.updated}
      paused={paused}
      onPause={toggle}
      mode={mode}
      onMode={onMode}
      other={other}
      settingsOpen={settingsOpen}
      dock={shown.crew && <MessagePanel messages={shown.crew.messages} now={shown.now} format={settings.time} rows={boxRows(settings.box)} preset={preset} />}
    >
      <div data-preset={settings.preset}>
        <Card style={{ maxWidth: 960, margin: '0 auto' }} styles={{ body: { padding: 0 } }}>
          <Flex align="center" justify="space-between" wrap gap={12} style={{ padding: '12px 16px' }}>
            <Typography.Title level={5} style={{ margin: 0 }}>
              Crew map
            </Typography.Title>
            <Flex align="center" gap={8} wrap>
              {counts &&
                COUNTER_STATES.map((s) => (
                  <Tag key={s} data-count={s} style={{ fontFamily: MONO, margin: 0, fontVariantNumeric: 'tabular-nums' }}>
                    <span aria-hidden style={{ color: preset.hues[STATE_MARKS[s].tone === 'text' ? 'idle' : STATE_MARKS[s].tone] }}>
                      {STATE_MARKS[s].glyph}
                    </span>{' '}
                    {counts[s]} {STATE_WORDS[s]}
                  </Tag>
                ))}
              <Flex align="center" gap={8}>
                <Typography.Text id="collapse-label">Collapse idle/done</Typography.Text>
                <Switch aria-labelledby="collapse-label" checked={collapse} onChange={(on) => void saveSettings(qc, { mode: on ? 'collapse' : 'cap' }).catch(() => undefined)} />
              </Flex>
              <LegendButton preset={preset} />
            </Flex>
          </Flex>
          <Divider style={{ margin: 0 }} />
          <div style={{ padding: '8px 16px 12px', color: token.colorText }}>
            {shown.crew ? (
              <Flights animator={animator} preset={preset}>
                <CrewTree crew={shown.crew} now={shown.now} collapse={collapse} preset={preset} motion={viewOf(animator, settings.style)} closed={fold.closed} onToggle={fold.flip} />
              </Flights>
            ) : (empty ?? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No crew yet" />)}
          </div>
        </Card>
      </div>
    </Shell>
  )
}

export function CrewScreen(props: CrewScreenProps) {
  const [mode, setMode] = useMode()
  return (
    <ConfigProvider theme={themeFor(mode)}>
      <Screen {...props} mode={mode} onMode={setMode} />
    </ConfigProvider>
  )
}
