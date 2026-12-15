// The shell of every page: the header (name, host, connection, update time, pause, theme, Settings), a left menu of pages and the
// Settings panel. The demo route and the live route draw their crew inside this one shell.
import { Badge, Button, Flex, Grid, Layout, Menu, Tag, Typography, theme } from 'antd'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CrewIcon, LogoIcon, MoonIcon, PauseIcon, PlayIcon, SlidersIcon, SunIcon } from './icons'
import { PANEL_ID, PANEL_WIDTH, SettingsPanel } from './SettingsPanel'
import { MONO, type Mode } from './theme'
import { clockSeconds } from './time'
import { useEscape } from './useEscape'
import { useReducedMotion } from './useMotion'

export const HEADER_PX = 56
// Under this width the panel covers the page. Above it the main column narrows to make room.
export const OVERLAY_BELOW_PX = 900

// The pages of the left menu. Crew Map is the only one today, and a later page adds an entry here.
export const PAGES = [{ key: 'crew', label: 'Crew Map', icon: <CrewIcon /> }] as const

export interface Connection {
  status: 'success' | 'processing' | 'warning' | 'error' | 'default'
  text: string
}

export interface ShellProps {
  host: string
  connection: Connection
  updated: number
  paused: boolean
  onPause: () => void
  mode: Mode
  onMode: (mode: Mode) => void
  // The link to the other route, so one route reaches the other.
  other: { href: string; label: string }
  settingsOpen?: boolean // the panel starts open, as the `#/settings` hash asks
  children: ReactNode
  dock?: ReactNode // fixed under the scrolling page, so it never moves
}

const useWide = () => {
  const query = `(min-width: ${OVERLAY_BELOW_PX + 1}px)`
  const [wide, setWide] = useState(() => (typeof window === 'undefined' ? true : window.matchMedia?.(query).matches ?? true))
  useEffect(() => {
    const m = window.matchMedia?.(query)
    if (!m) return
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return wide
}

function Header({ host, connection, updated, paused, onPause, mode, onMode, other, settingsOpen, onSettings, settingsRef }: Pick<ShellProps, 'host' | 'connection' | 'updated' | 'paused' | 'onPause' | 'mode' | 'onMode' | 'other'> & { settingsOpen: boolean; onSettings: () => void; settingsRef: React.Ref<HTMLButtonElement> }) {
  const { token } = theme.useToken()
  const screens = Grid.useBreakpoint()
  const narrow = screens.sm === false
  return (
    <Flex component="header" align="center" justify="space-between" gap={8} style={{ height: HEADER_PX, flex: 'none', padding: '0 24px', background: token.colorBgContainer, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
      <Flex align="center" gap={12} style={{ minWidth: 0 }}>
        <Flex align="center" gap={8} style={{ color: token.colorPrimary }}>
          <LogoIcon />
          <Typography.Title level={4} style={{ margin: 0 }}>
            Bridge
          </Typography.Title>
        </Flex>
        <Tag style={{ fontFamily: MONO, margin: 0 }}>{host}</Tag>
        {!narrow && <Badge status={paused ? 'warning' : connection.status} text={paused ? 'Paused' : connection.text} />}
        {!narrow && <Typography.Link href={other.href}>{other.label}</Typography.Link>}
      </Flex>
      <Flex align="center" gap={8}>
        {!narrow && (
          <Typography.Text type="secondary">
            Updated <span style={{ fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{clockSeconds(updated)}</span>
          </Typography.Text>
        )}
        <Button aria-label={paused ? 'Resume updates' : 'Pause updates'} aria-pressed={paused} icon={paused ? <PlayIcon /> : <PauseIcon />} onClick={onPause} />
        <Button aria-label={mode === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'} icon={mode === 'dark' ? <SunIcon /> : <MoonIcon />} onClick={() => onMode(mode === 'dark' ? 'light' : 'dark')} />
        <Button ref={settingsRef} icon={<SlidersIcon />} onClick={onSettings} aria-expanded={settingsOpen} aria-controls={PANEL_ID} aria-label={narrow ? 'Settings' : undefined}>
          {narrow ? null : 'Settings'}
        </Button>
      </Flex>
    </Flex>
  )
}

export function Shell({ children, dock, settingsOpen = false, ...header }: ShellProps) {
  const { token } = theme.useToken()
  const reduced = useReducedMotion()
  const wide = useWide()
  const [open, setOpen] = useState(settingsOpen)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    settingsButton.current?.focus()
  }, [])
  useEscape(open, close)
  // The page fills the window and the crew card scrolls above the docked messages, so the messages never move.
  useEffect(() => {
    const prev = document.body.style.margin
    document.body.style.margin = '0'
    return () => void (document.body.style.margin = prev)
  }, [])
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: token.colorBgLayout, color: token.colorText }}>
      <Header {...header} settingsOpen={open} onSettings={() => setOpen((o) => !o)} settingsRef={settingsButton} />
      <Layout hasSider style={{ flex: 1, minHeight: 0, background: 'transparent' }}>
        <Layout.Sider breakpoint="sm" collapsedWidth={56} width={208} theme="light" style={{ borderInlineEnd: `1px solid ${token.colorBorderSecondary}` }}>
          <Menu aria-label="Main menu" mode="inline" selectedKeys={['crew']} items={PAGES.map(({ key, label, icon }) => ({ key, label, icon }))} style={{ borderInlineEnd: 0, padding: 8 }} />
        </Layout.Sider>
        {/* The column narrows by the width of the panel, so the panel never covers the map on a wide window. */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', marginInlineEnd: open && wide ? PANEL_WIDTH : 0, transition: reduced ? 'none' : 'margin-inline-end .25s cubic-bezier(.4,0,.2,1)' }}>
          <main style={{ flex: 1, overflow: 'auto', padding: 16 }}>{children}</main>
          {dock}
        </div>
      </Layout>
      <SettingsPanel open={open} onClose={close} mode={header.mode} onMode={header.onMode} top={HEADER_PX} />
    </div>
  )
}
