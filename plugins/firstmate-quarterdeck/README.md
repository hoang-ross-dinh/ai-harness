# firstmate-quarterdeck

A live, read-only view of the firstmate, its second mates and their workers, as a Claude Code mod.

## Setup

Install the plugin from the marketplace `hoang-ai-skills`:

```
/plugin install firstmate-quarterdeck --marketplace ross-dinh/ai-skills
```

1. Enable the plugin `firstmate-quarterdeck` from the marketplace `hoang-ai-skills` in the settings of the firstmate home.
2. Set `FM_QUARTERDECK=1` in the `env` block of the local settings file (`.claude/settings.local.json`). Without it the mod does nothing.
3. Start Claude Code in the firstmate home (or a second mate home). The mod takes the session working directory as the home when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. No other variable is needed.

In any other directory the live `/quarterdeck` stays off. A toast says so once per session, and the pane shows `quarterdeck is off: <dir> is not a firstmate home`.

## Commands

- `/quarterdeck` opens or closes the live pane. `/quarterdeck cap` and `/quarterdeck collapse` set the layout mode.
- `/quarterdeck-demo` runs an invented crew. It reads no record and works in any directory.
- `/quarterdeck-settings` opens the settings pane (a Preset row for the colours, then the blink time, speed and style, and the refresh interval, with a short sample). The saved choice of a row is marked `✓`. The `Legend…` button opens the legend of every symbol in a pane of its own, and Esc or `← Back` returns to the settings. It works in any directory. `/quarterdeck-settings <preset>` sets a colour preset at once.

## Permission prompts

A Claude Code permission prompt leaves no firstmate record, so the pane could not see it. The plugin carries a small hook script, `scripts/attention.sh`, for this:

- `Notification` with the matcher `permission_prompt` writes the marker `$FM_TASK_INBOX.attention` (`state/<id>.inbox.attention`), with the time, the session, the agent and the message.
- `PostToolUse`, `PostToolUseFailure`, `PermissionDenied`, `UserPromptSubmit`, `Stop`, `StopFailure` and `SessionEnd` remove it, only for the same session and agent that wrote it.
- The pane shows the yellow `◆` for that agent with the row text `permission` (`permission: <tool>` when the message names one). A marker older than the last activity of the agent is ignored.
- Without `FM_TASK_INBOX` (every firstmate launch exports it, second mates too) the script does nothing and exits 0. It writes only the marker file.

The hook runs in the sessions of the workers, not only in the firstmate home, so enable the plugin at user level: add `"firstmate-quarterdeck@hoang-ai-skills": true` to the `enabledPlugins` block of `~/.claude/settings.json`. This is safe: the pane stays off without `FM_QUARTERDECK=1` and outside a firstmate home, and the hook does nothing without `FM_TASK_INBOX`.

## Structure

The mod is TypeScript. `hooks/register.ts` is the entry that `hooks/hooks.json` names. The other files are in four layers:

- `hooks/model/`: pure records, crew and refresh choices. No `$`, no I/O.
- `hooks/data/`: the reader of the firstmate home, the mock source and the demo scenario.
- `hooks/view/`: drawing, plan, text, colours, blink and flights. Pure functions of their input.
- `hooks/app/`: the one stateful layer: the session, the poll and frame timers, the blinkers, the commands and the settings handlers.

Imports point down: `app -> view -> model` and `app -> data -> model`. `types.ts` imports nothing, and only `register.ts` and the files of `app/` import `app/`. A file of `app/` may import any layer. `sh tests/layers.test.sh` fails on any other import. Run `npm test` after a change: it runs the plugin tests (including the host-call journal in `tests/journal.test.ts`), the hook script test, the layer test, `claude plugin validate .` and the type gate.

## Tests

`npm test` in this directory runs `claude plugin test .` (the `.test.ts` files) and `sh tests/attention.test.sh` (the hook script, which the plugin test sandbox cannot spawn), `sh tests/layers.test.sh` (the import layers), `claude plugin validate .` (the host loads the entry named in `hooks.json`) and the type gate `tsc -p tsconfig.check.json`, and fails when any fails. The type gate extends the config that Claude Code writes to `.claude-plugin/types/` (it is not in git), so on a fresh clone run one mod load first: `claude --plugin-dir .`. Without that directory `npm test` prints a line that says so and fails.

The mod only reads. Its one write is the saved settings in the Claude Code plugin store. The hook script writes only the marker file.
