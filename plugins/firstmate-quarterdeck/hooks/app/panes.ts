// quarterdeck panes: the id of the main pane and the host's own record of which panes are open.
// `$`-taking helpers are function declarations: the host follows `$` across files only into those.
import type { EngineInterface as Host } from 'claude-code'

export const PANE = 'quarterdeck'
// The body rows that the main pane asks for while it sits inline above the prompt. A request, not a grant: the host opens the frame that tall
// up to what the layout spares, and a frame is no taller than its content (checked live), so a high number costs no blank rows. The host's
// default without it is a third of the room, which hides the messages box. 30 holds the header, the firstmate line, a map of 3 second mates
// with their workers and the box. The dock ignores it.
export const INLINE_ROWS = 30

export async function paneUp($: Host, id: string) {
  return (await $.ui.panes()).some((p) => p.id === id)
}

export function paneIsUp($: Host) {
  return paneUp($, PANE)
}
