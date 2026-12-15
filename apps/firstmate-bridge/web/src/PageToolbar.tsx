// The page items of a card header, in two parts: the actions (Live/Demo switch, pause, and what the page adds) and the status
// (connection state and update time). They sit in the page and not in the global header, because every page has its own data source.
// Each part is one group that wraps whole. All controls are 32 px high.
import { Badge, Button, Flex, Segmented, Typography } from 'antd'
import type { ReactNode } from 'react'
import { PauseIcon, PlayIcon } from './icons'
import { MONO } from './theme'
import { clockSeconds } from './time'

export interface Connection {
  status: 'success' | 'processing' | 'warning' | 'error' | 'default'
  text: string
}

export interface PageActionsProps {
  demo: boolean
  // A page has a live route and a demo route. The switch only moves between them.
  routes: { live: string; demo: string }
  onRoute: (hash: string) => void
  paused: boolean
  onPause: () => void
  children?: ReactNode // more actions of the page, such as the legend button
}

export function PageActions({ demo, routes, onRoute, paused, onPause, children }: PageActionsProps) {
  return (
    <Flex role="toolbar" aria-label="Page actions" align="center" gap={8} data-toolbar>
      <Segmented aria-label="Data source" options={[{ value: 'live', label: 'Live' }, { value: 'demo', label: 'Demo' }]} value={demo ? 'demo' : 'live'} onChange={(v) => onRoute(v === 'demo' ? routes.demo : routes.live)} />
      <Button aria-label={paused ? 'Resume updates' : 'Pause updates'} aria-pressed={paused} icon={paused ? <PlayIcon /> : <PauseIcon />} onClick={onPause} />
      {children}
    </Flex>
  )
}

export function PageStatus({ connection, updated, paused }: { connection: Connection; updated: number; paused: boolean }) {
  return (
    <Flex align="center" gap={12} data-status>
      <Badge status={paused ? 'warning' : connection.status} text={paused ? 'Paused' : connection.text} />
      <Typography.Text type="secondary">
        Updated <span style={{ fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{clockSeconds(updated)}</span>
      </Typography.Text>
    </Flex>
  )
}
