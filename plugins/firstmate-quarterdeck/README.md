# firstmate-quarterdeck

A live, read-only view of the firstmate, its second mates and their workers, as a Claude Code mod.

## Setup

1. Enable the plugin `firstmate-quarterdeck` from the marketplace `hoang-ai-skills` in the settings of the firstmate home.
2. Set `FM_QUARTERDECK=1` in the `env` block of the local settings file (`.claude/settings.local.json`). Without it the mod does nothing.
3. Start Claude Code in the firstmate home (or a second mate home). The mod takes the session working directory as the home when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. No other variable is needed.

In any other directory the live `/quarterdeck` stays off. A toast says so once per session, and the pane shows `quarterdeck is off: <dir> is not a firstmate home`.

## Commands

- `/quarterdeck` opens or closes the live pane. `/quarterdeck cap` and `/quarterdeck collapse` set the layout mode.
- `/quarterdeck-demo` runs an invented crew. It reads no record and works in any directory.
- `/quarterdeck-settings` opens the settings pane (a Preset row for the colours, then the blink time, speed and style, and the refresh interval, with a short sample). The saved choice of a row is marked `✓`. The `Legend…` button opens the legend of every symbol in a pane of its own, and Esc or `← Back` returns to the settings. It works in any directory. `/quarterdeck-settings <preset>` sets a colour preset at once.

The mod only reads. Its one write is the saved settings in the Claude Code plugin store.
