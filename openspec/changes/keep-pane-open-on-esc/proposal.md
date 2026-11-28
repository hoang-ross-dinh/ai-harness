## Why

The live pane and the demo pane take no focus. WHEN the captain presses Esc to stop Claude Code, the host also closes the pane, because the pane was opened to close on Esc. The captain loses the view every time they stop a run. The captain wants Esc to leave the live pane open.

## What Changes

The captain approved the change ("qd: go, ensure we have openspec specs to record our decisions") and made 3 decisions.

1. **D1, Esc leaves the live pane and the demo pane open.** The two panes open with no `closeOnEscape` key. Esc stops Claude Code and nothing else.
2. **D2, the settings and legend panes keep Esc.** They open with focus, so Esc reaches them. Esc in the settings pane closes it. Esc in the legend pane brings the settings pane back. No change.
3. **D3, `/quarterdeck` stays the way to close the live pane.** It is the existing toggle. There is no new key. `/quarterdeck-demo` closes the demo the same way.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-activation`: the open and close requirement says Esc keeps the live pane open and the command closes it.
- `quarterdeck-demo`: the start and stop requirement says Esc keeps the demo pane open.
- `quarterdeck-settings`: a new requirement records that Esc closes the settings and legend panes.

No record is read or written differently. The mod stays a view: it writes no firstmate record, sends no message and changes no tmux window.

## Impact

- `plugins/firstmate-quarterdeck/hooks/app/commands.ts` (the two `$.ui.open` calls), `tests/esc.test.ts`, the payload hashes of `tests/journal.test.ts`, and the README line on `/quarterdeck`.
- The captain can no longer close the live pane or the demo with Esc. The captain runs `/quarterdeck` or `/quarterdeck-demo` instead.
