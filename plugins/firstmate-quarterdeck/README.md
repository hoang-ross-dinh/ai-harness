# firstmate-quarterdeck

A live, read-only view of the firstmate, its second mates and their workers, as a Claude Code mod.

## Setup

Install the plugin from the marketplace `ai-harness`:

```
/plugin install firstmate-quarterdeck --marketplace hoang-ross-dinh/ai-harness
```

1. Enable the plugin `firstmate-quarterdeck` from the marketplace `ai-harness` in the settings of the firstmate home.
2. Set `FM_QUARTERDECK=1` in the `env` block of the local settings file (`.claude/settings.local.json`). Without it the mod does nothing.
3. Start Claude Code in the firstmate home (or a second mate home). The mod takes the session working directory as the home when `bin/fm-session-start.sh` and `AGENTS.md` exist in it. No other variable is needed.

In any other directory the live `/quarterdeck` stays off. A toast says so once per session, and the pane shows `quarterdeck is off: <dir> is not a firstmate home`.

## Commands

- `/quarterdeck` opens or closes the live pane. Esc does not close the live pane (it stops Claude Code and leaves the pane open), and `/quarterdeck` does. `/quarterdeck cap` and `/quarterdeck collapse` set the layout mode. In collapse mode, when the pane is too short for the map, an open deck shows at most 3 active workers and the idle and finished ones behind one `+N idle/done` line.
- `/quarterdeck-demo` runs an invented crew. It reads no record and works in any directory.
- `/quarterdeck-settings` opens the settings pane (a Preset row for the colours, a Time row and a Box row, then the blink time, speed and style, and the refresh interval, with a short sample). The saved choice of a row is marked `✓`. The `Legend…` button opens the legend of every symbol in a pane of its own, and Esc or `← Back` returns to the settings. While the pointer is on a row of choices, a card shows a short meaning of the row (a terminal that does not report mouse motion shows no card. Checked in a live pane at 50, 39 and 30 columns. Below 40 columns the pane scrolls, and a card under a row at the bottom edge of the visible rows is clipped until the pane is scrolled). It works in any directory. `/quarterdeck-settings <preset>` sets a colour preset at once.

## The pane

- A worker or second mate that is gone (its window is closed or its session ended) shows a red `✖` when it stopped unexpectedly, and a `✓` in the idle colour of the preset when the last line of its status log says `done` or `ready`.
- The **messages box** (the rule `── messages ──` and the newest messages under it, each with a time, the sender, the receiver and the start of the text) is docked to the bottom edge of the pane at a fixed height. Blank rows sit between the agents map and the box, so the box does not move when agents come and go.
- The **Box** setting is the number of message rows: 3, 4, 5, 6, 8, 10, 12 or 15 (default 5). The rule is extra, so the default box is 6 rows high.
- The **Time** setting is the time text of a message: `relative` (`now`, `45s`, `12m`, `2h40m`, `2d`), `clock` (`10:42`, and `17 Oct 10:42` for another day) or `dynamic` (default: relative under 3 hours, then the clock). The text advances at each refresh of the records.
- When the pane is too short for the whole map and the box, the map is cut first and a line `+N more` stands in for the agents it drops. The line ends in a yellow `◆` and a count (`+4 more, 1 ◆`) when a dropped agent waits for you. When even the header and the box do not fit, the box shrinks toward 3 message rows and the rule.
- A second mate or a worker with a last report has a second line under its name with the report, cut to the pane width with `…`. A mate or a worker with no report has one line. The firstmate line keeps its report at the end of the line, and a quiet deck (one summary line) shows no report. While the pointer is on a cut report line or a cut message line of the box, a card shows the whole text: under a report line and above a message line, or on the other side when it does not fit there. The pane has no pointer hook, so the card is a declarative hover that the host shows. A terminal that does not report mouse motion shows no card.
- The pane fills the height of a docked pane. An inline pane (a terminal under 110 columns) draws the map and the box with no blank row and no cut. The host opens an inline frame at a third of the room unless the mod asks for rows, so the pane asks for 30 body rows (`INLINE_ROWS`). The host grants up to what the layout spares, and the frame is no taller than the content. Where the room is smaller, the person scrolls the frame to reach the box.

## Permission prompts

A Claude Code permission prompt leaves no firstmate record, so the pane could not see it. The plugin carries a small hook script, `scripts/attention.sh`, for this:

- `Notification` with the matcher `permission_prompt` writes the marker `$FM_TASK_INBOX.attention` (`state/<id>.inbox.attention`), with the time, the session, the agent and the message.
- `PostToolUse`, `PostToolUseFailure`, `PermissionDenied`, `UserPromptSubmit`, `Stop`, `StopFailure` and `SessionEnd` remove it, only for the same session and agent that wrote it.
- The pane shows the yellow `◆` for that agent with the row text `permission` (`permission: <tool>` when the message names one). A marker older than the last activity of the agent is ignored.
- Without `FM_TASK_INBOX` (every firstmate launch exports it, second mates too) the script does nothing and exits 0. It writes only the marker file.

The hook runs in the sessions of the workers, not only in the firstmate home, so enable the plugin at user level: add `"firstmate-quarterdeck@ai-harness": true` to the `enabledPlugins` block of `~/.claude/settings.json`. This is safe: the pane stays off without `FM_QUARTERDECK=1` and outside a firstmate home, and the hook does nothing without `FM_TASK_INBOX`.

## Structure

The mod is TypeScript. `hooks/register.ts` is the entry that `hooks/hooks.json` names. The other files are in four layers:

- `hooks/model/`: pure records, crew and refresh choices. No `$`, no I/O.
- The `record-*.ts` files of `hooks/model/` and `hooks/data/` are the generated copy of the shared records reader, `packages/firstmate-records`, which the Bridge reads with too. Do not edit them here: edit the package and run `yarn sync` there. The plugin loads only its own folder, so it carries the copy.
- `hooks/data/`: the reader of the firstmate home, the mock source and the demo scenario.
- `hooks/view/`: drawing, plan, text, colours, blink and flights. Pure functions of their input.
- `hooks/app/`: the one stateful layer: the session, the poll and frame timers, the blinkers, the commands and the settings handlers.

Imports point down: `app -> view -> model` and `app -> data -> model`. `types.ts` imports nothing, and only `register.ts` and the files of `app/` import `app/`. A file of `app/` may import any layer. `sh tests/layers.test.sh` fails on any other import. Run `npm test` after a change: it runs the plugin tests (including the host-call journal in `tests/journal.test.ts`), the hook script test, the layer test, `claude plugin validate .` and the type gate.

## Tests

`npm test` in this directory runs `claude plugin test .` (the `.test.ts` files) and `sh tests/attention.test.sh` (the hook script, which the plugin test sandbox cannot spawn), `sh tests/layers.test.sh` (the import layers), `sh tests/records-copy.test.sh` (the shared records copy is in step with its package), `claude plugin validate .` (the host loads the entry named in `hooks.json`) and the type gate `tsc -p tsconfig.check.json`, and fails when any fails. The type gate extends the config that Claude Code writes to `.claude-plugin/types/` (it is not in git), so on a fresh clone run one mod load first: `claude --plugin-dir .`. Without that directory `npm test` prints a line that says so and fails.

The mod only reads. Its one write is the saved settings in the Claude Code plugin store. The hook script writes only the marker file.
