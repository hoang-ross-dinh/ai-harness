// The shell of every page: the global header (name, host, theme, Settings), a left menu of pages and the Settings panel.
// It builds the menu and the page tab of the panel from the page list it is given, so a new page needs no change here.
// Page items (connection, pause, Live/Demo) live in the card header of the page itself.
import { Button, Flex, Grid, Layout, Menu, Tag, Typography, theme } from 'antd'
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { LogoIcon, MoonIcon, SlidersIcon, SunIcon } from './icons'
import { PANEL_ID, PANEL_WIDTH, SettingsPanel, type SettingsTabProps } from './SettingsPanel'
import { MONO, type Mode } from './theme'
import { useEscape } from './useEscape'
import { useReducedMotion } from './useMotion'

export const HEADER_PX = 56
// Under this width the panel covers the page. Above it the main column narrows to make room.
export const OVERLAY_BELOW_PX = 900

// What the shell gives a page: whether its demo route is open, and the page theme.
export interface PageProps {
  demo: boolean
  mode: Mode
  hash: string // the whole hash, for a page with routes below its own, such as `#/tasks/<key>`
}

// One entry of the page list: everything the shell needs to show a page.
export interface PageDef {
  key: string
  label: string // the menu entry and the title of the page tab in Settings
  icon: ReactNode
  hash: string // the route of the page
  demoHash?: string // a second route that draws the same page in demo mode
  Page: ComponentType<PageProps>
  SettingsTab: ComponentType<SettingsTabProps>
}

export interface ShellProps {
  pages: readonly PageDef[]
  pageKey: string // the open page
  host: string
  mode: Mode
  onMode: (mode: Mode) => void
  settingsOpen?: boolean // the panel starts open, as the `#/settings` hash asks
  children: ReactNode // the open page
}

// The layout a page draws inside the shell: the scrolling page and, under it, a dock that never moves.
export function PageBody({ children, dock }: { children: ReactNode; dock?: ReactNode }) {
  return (
    <>
      <main style={{ flex: 1, overflow: 'auto', padding: 16 }}>{children}</main>
      {dock}
    </>
  )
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

function Header({ host, mode, onMode, settingsOpen, onSettings, settingsRef }: Pick<ShellProps, 'host' | 'mode' | 'onMode'> & { settingsOpen: boolean; onSettings: () => void; settingsRef: React.Ref<HTMLButtonElement> }) {
  const { token } = theme.useToken()
  const narrow = Grid.useBreakpoint().sm === false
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
      </Flex>
      <Flex align="center" gap={8}>
        <Button aria-label={mode === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'} icon={mode === 'dark' ? <SunIcon /> : <MoonIcon />} onClick={() => onMode(mode === 'dark' ? 'light' : 'dark')} />
        <Button ref={settingsRef} icon={<SlidersIcon />} onClick={onSettings} aria-expanded={settingsOpen} aria-controls={PANEL_ID} aria-label={narrow ? 'Settings' : undefined}>
          {narrow ? null : 'Settings'}
        </Button>
      </Flex>
    </Flex>
  )
}

export function Shell({ pages, pageKey, children, settingsOpen = false, ...header }: ShellProps) {
  const { token } = theme.useToken()
  const reduced = useReducedMotion()
  const wide = useWide()
  const [open, setOpen] = useState(settingsOpen)
  // The shell stays mounted across routes, so a later `#/settings` must open the panel too, not only the first one.
  useEffect(() => {
    if (settingsOpen) setOpen(true)
  }, [settingsOpen])
  const settingsButton = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    settingsButton.current?.focus()
  }, [])
  useEscape(open, close)
  // The page fills the window and its card scrolls above the dock, so the dock never moves.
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
          <Menu aria-label="Main menu" mode="inline" selectedKeys={[pageKey]} items={pages.map(({ key, label, icon, hash }) => ({ key, icon, label: <a href={hash}>{label}</a> }))} style={{ borderInlineEnd: 0, padding: 8 }} />
        </Layout.Sider>
        {/* The column narrows by the width of the panel, so the panel never covers the map on a wide window. */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', marginInlineEnd: open && wide ? PANEL_WIDTH : 0, transition: reduced ? 'none' : 'margin-inline-end .25s cubic-bezier(.4,0,.2,1)' }}>
          {children}
        </div>
      </Layout>
      <SettingsPanel open={open} onClose={close} mode={header.mode} onMode={header.onMode} top={HEADER_PX} tabs={pages.filter((p) => p.key === pageKey).map(({ key, label, SettingsTab }) => ({ key, label, Tab: SettingsTab }))} />
    </div>
  )
}
