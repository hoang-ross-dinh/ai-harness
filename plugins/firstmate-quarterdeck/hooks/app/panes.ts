// quarterdeck panes: the id of the main pane and the host's own record of which panes are open.
// `$`-taking helpers are function declarations: the host follows `$` across files only into those.
import type { EngineInterface as Host } from 'claude-code'

export const PANE = 'quarterdeck'

export async function paneUp($: Host, id: string) {
  return (await $.ui.panes()).some((p) => p.id === id)
}

export function paneIsUp($: Host) {
  return paneUp($, PANE)
}
