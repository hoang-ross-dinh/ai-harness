// The toolbar in the card header of a page: the Live/Demo switch, the connection state, the update time and the pause button.
// It sits in the page and not in the global header, because every page has its own data source and its own state.
import { Badge, Button, Flex, Segmented, Typography } from 'antd'
import { PauseIcon, PlayIcon } from './icons'
import { MONO } from './theme'
import { clockSeconds } from './time'

export interface Connection {
  status: 'success' | 'processing' | 'warning' | 'error' | 'default'
  text: string
}

export interface PageToolbarProps {
  demo: boolean
  // A page has a live route and a demo route. The switch only moves between them.
  routes: { live: string; demo: string }
  onRoute: (hash: string) => void
  connection: Connection
  updated: number
  paused: boolean
  onPause: () => void
}

export function PageToolbar({ demo, routes, onRoute, connection, updated, paused, onPause }: PageToolbarProps) {
  return (
    <Flex role="toolbar" aria-label="Page toolbar" align="center" wrap gap={8} data-toolbar>
      <Segmented aria-label="Data source" options={[{ value: 'live', label: 'Live' }, { value: 'demo', label: 'Demo' }]} value={demo ? 'demo' : 'live'} onChange={(v) => onRoute(v === 'demo' ? routes.demo : routes.live)} />
      <Badge status={paused ? 'warning' : connection.status} text={paused ? 'Paused' : connection.text} />
      <Typography.Text type="secondary">
        Updated <span style={{ fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{clockSeconds(updated)}</span>
      </Typography.Text>
      <Button aria-label={paused ? 'Resume updates' : 'Pause updates'} aria-pressed={paused} icon={paused ? <PlayIcon /> : <PauseIcon />} onClick={onPause} />
    </Flex>
  )
}
