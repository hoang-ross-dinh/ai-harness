## Context

The host closes a pane on Esc only WHEN the open call sets `closeOnEscape` to `true`. The live and demo panes set it, and they take no focus. So one Esc stopped Claude Code and closed the pane. The settings and legend panes take focus and need Esc to leave them.

## Decisions

1. **Leave the key out, do not set `false`.** The host check on `ui.open` accepts `focus`, `closeOnEscape` and `holdToasts` only as `true` or left out, and it refuses `false` (the plugin test engine reports `ui.open: closeOnEscape is true or left out (host check)`). A pane closes on Esc only WHEN the key is `true`. So "off" is the key left out. A first try with `closeOnEscape: false` made the host check refuse the open in the plugin tests.
2. **No focus on the live pane.** Focus would keep Esc away from Claude Code and would take the keyboard from the captain's prompt. This is the reverse of the goal.
3. **The toggle is the close.** `/quarterdeck` already closes the live pane while it is open, and `/quarterdeck-demo` closes the demo. No new key and no new command.
4. **The pane-gone paths stay.** The poll and the blinker still check WHETHER the pane is up, because the host can drop a pane for another reason (an unload, or a settings or legend pane closed by Esc). Only the comment that named Esc for the live and demo panes changed.
5. **The journal payload hashes change, the order hashes do not.** The two journal tests hash the whole call trace. The argument `closeOnEscape: true` is gone from two `ui.open` calls, so the payload hash of the live trace and the demo trace changes. The call counts and the order hashes stay the same, which shows that only the argument changed.

## Risks

- A captain who is used to Esc must run `/quarterdeck` to close the pane. The README says so in one sentence.
- The test `tests/esc.test.ts` fails WHEN a `closeOnEscape` key comes back on the live or demo open.

## Verification

A live run in a private tmux server (Claude Code 2.1.332, `--plugin-dir`, `FM_QUARTERDECK=1`): while Claude Code worked on a long answer, Esc stopped the answer and the demo pane stayed open. In the live pane Esc left the pane open and `/quarterdeck` closed it.
