import { createHash } from 'node:crypto'
import type { BridgeConfig } from './config.js'

export interface EnvInfo {
  envId: string
  hostLabel: string
  homes: string[]
}

// The id names one environment, so a page that later talks to several Bridge servers can tell their payloads apart.
// It is derived from the config, so it needs no setting and stays the same across restarts. It is not a secret.
export function envInfo(config: BridgeConfig): EnvInfo {
  const envId = createHash('sha256').update(`${config.hostLabel}\n${config.homes[0]}`).digest('hex').slice(0, 12)
  return { envId, hostLabel: config.hostLabel, homes: config.homes }
}
