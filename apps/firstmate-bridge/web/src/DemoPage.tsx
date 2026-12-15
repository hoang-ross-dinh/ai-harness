// The demo page: an invented crew on the target look of Bridge (header, crew card, messages panel, Settings drawer).
// It reads no record and opens no crew stream. Settings are the real ones, so a change here reaches every tab.
import { useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Card, ConfigProvider, Divider, Flex, Grid, Switch, Tag, Typography, theme } from 'antd'
import { useEffect, useState, type ReactNode } from 'react'
import { LogoIcon, MoonIcon, PauseIcon, PlayIcon, SlidersIcon, SunIcon } from './icons'
import { MessagePanel } from './MessagePanel'
import { CrewTree } from './CrewTree'
import { SettingsDrawer } from './SettingsDrawer'
import { saveSettings, useSettings } from './settings'
import { MONO, presetFor, presetOf, boxRows, themeFor, type Mode } from './theme'
import { clockSeconds } from './time'
import { viewOf } from './motion'
import { COLLAPSED_BY_DEFAULT } from './demo'
import { useDemoCrew } from './useDemo'
import { useMotion } from './useMotion'
import { COUNTER_STATES, STATE_WORDS, countByState, flipId } from './view'
import { useNow } from './useNow'
import type { Crew } from '../../server/crew/types'

export const HOST_LABEL = 'box-demo'
export const MODE_KEY = 'bridge-theme'

// The theme is a choice of this browser, not a shared setting: the stored value wins, then the system preference.
export function initialMode(stored: string | null | undefined, prefersDark: boolean): Mode {
  return stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light'
}
function useMode(): [Mode, () => void] {
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window === 'undefined') return 'light'
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(MODE_KEY)
    } catch {
      // A browser that blocks storage keeps the system preference.
    }
    return initialMode(stored, window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  })
  const flip = () =>
    setMode((m) => {
      const next = m === 'dark' ? 'light' : 'dark'
      try {
        window.localStorage.setItem(MODE_KEY, next)
      } catch {
        // The choice then lasts until the tab closes.
      }
      return next
    })
  return [mode, flip]
}

// The shown crew, its clock and its update time freeze together while paused. The crew keeps playing underneath.
function usePause(crew: Crew, now: number) {
  const [paused, setPaused] = useState(false)
  const [updated, setUpdated] = useState(Date.now)
  const [frozen, setFrozen] = useState<{ crew: Crew; now: number; updated: number }>()
  useEffect(() => setUpdated(Date.now()), [crew])
  const toggle = () => setPaused((p) => !p)
  // The snapshot is taken at the click only, so the effect depends on `paused` alone.
  useEffect(() => setFrozen(paused ? { crew, now, updated } : undefined), [paused])
  return { paused, toggle, shown: frozen ?? { crew, now, updated } }
}

function Header({ mode, onMode, paused, onPause, updated, onSettings }: { mode: Mode; onMode: () => void; paused: boolean; onPause: () => void; updated: number; onSettings: () => void }) {
  const { token } = theme.useToken()
  const screens = Grid.useBreakpoint()
  const narrow = screens.sm === false
  return (
    <Flex component="header" align="center" justify="space-between" wrap gap={8} style={{ padding: '10px 24px', background: token.colorBgContainer, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
      <Flex align="center" gap={12} wrap>
        <Flex align="center" gap={8} style={{ color: token.colorPrimary }}>
          <LogoIcon />
          <Typography.Title level={4} style={{ margin: 0 }}>
            Bridge
          </Typography.Title>
        </Flex>
        <Tag style={{ fontFamily: MONO, margin: 0 }}>{HOST_LABEL}</Tag>
        <Badge status={paused ? 'warning' : 'success'} text={paused ? 'Paused' : 'Demo crew'} />
        <Typography.Link href="#/">Live crew</Typography.Link>
      </Flex>
      <Flex align="center" gap={8}>
        {!narrow && (
          <Typography.Text type="secondary">
            Updated <span style={{ fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{clockSeconds(updated)}</span>
          </Typography.Text>
        )}
        <Button aria-label={paused ? 'Resume updates' : 'Pause updates'} aria-pressed={paused} icon={paused ? <PlayIcon /> : <PauseIcon />} onClick={onPause} />
        <Button aria-label={mode === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'} icon={mode === 'dark' ? <SunIcon /> : <MoonIcon />} onClick={onMode} />
        <Button icon={<SlidersIcon />} onClick={onSettings} aria-label={narrow ? 'Settings' : undefined}>
          {narrow ? null : 'Settings'}
        </Button>
      </Flex>
    </Flex>
  )
}

function Page({ children }: { children: ReactNode }) {
  const { token } = theme.useToken()
  // The page fills the window and the crew card scrolls above the docked messages panel, so the panel never moves.
  useEffect(() => {
    const prev = document.body.style.margin
    document.body.style.margin = '0'
    return () => void (document.body.style.margin = prev)
  }, [])
  return <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: token.colorBgLayout, color: token.colorText }}>{children}</div>
}

function DemoContent({ mode, onMode }: { mode: Mode; onMode: () => void }) {
  const qc = useQueryClient()
  const { token } = theme.useToken()
  const [drawer, setDrawer] = useState(false)
  const settings = useSettings()
  const collapse = settings.mode === 'collapse'
  const preset = presetFor(presetOf(settings.preset), mode)
  const live = useDemoCrew()
  const ticking = useNow()
  const { paused, toggle, shown } = usePause(live, ticking)
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(COLLAPSED_BY_DEFAULT))
  const animator = useMotion(shown.crew, collapse, { blink: settings.blink, speed: settings.speed }, closed)
  const counts = countByState(shown.crew)
  return (
    <Page>
      <Header mode={mode} onMode={onMode} paused={paused} onPause={toggle} updated={shown.updated} onSettings={() => setDrawer(true)} />
      <main style={{ flex: 1, overflow: 'auto', padding: 16 }} data-preset={settings.preset}>
        <Card style={{ maxWidth: 960, margin: '0 auto' }} styles={{ body: { padding: 0 } }}>
          <Flex align="center" justify="space-between" wrap gap={12} style={{ padding: '12px 16px' }}>
            <Typography.Title level={5} style={{ margin: 0 }}>
              Crew map
            </Typography.Title>
            <Flex align="center" gap={8} wrap>
              {COUNTER_STATES.map((s) => (
                <Tag key={s} data-count={s} style={{ fontFamily: MONO, margin: 0, fontVariantNumeric: 'tabular-nums' }}>
                  <span aria-hidden style={{ color: preset.hues[s === 'finished' ? 'idle' : s] }}>
                    {{ working: '●', waiting: '◆', stopped: '✖', finished: '✓', idle: '○' }[s]}
                  </span>{' '}
                  {counts[s]} {STATE_WORDS[s]}
                </Tag>
              ))}
              <Flex align="center" gap={8}>
                <Typography.Text id="collapse-label">Collapse idle/done</Typography.Text>
                <Switch aria-labelledby="collapse-label" checked={collapse} onChange={(on) => void saveSettings(qc, { mode: on ? 'collapse' : 'cap' }).catch(() => undefined)} />
              </Flex>
            </Flex>
          </Flex>
          <Divider style={{ margin: 0 }} />
          <div style={{ padding: '8px 16px 12px', color: token.colorText }}>
            <CrewTree crew={shown.crew} now={shown.now} collapse={collapse} preset={preset} motion={viewOf(animator, preset, settings.style)} closed={closed} onToggle={(id) => setClosed((prev) => flipId(prev, id))} />
          </div>
        </Card>
      </main>
      <MessagePanel messages={shown.crew.messages} now={shown.now} format={settings.time} rows={boxRows(settings.box)} preset={preset} />
      <SettingsDrawer open={drawer} onClose={() => setDrawer(false)} mode={mode} />
    </Page>
  )
}

export function DemoPage() {
  const [mode, flip] = useMode()
  return (
    <ConfigProvider theme={themeFor(mode)}>
      <DemoContent mode={mode} onMode={flip} />
    </ConfigProvider>
  )
}
