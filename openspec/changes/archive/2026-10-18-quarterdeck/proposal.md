## Why

The captain runs one firstmate, three second mates and their workers, and today sees them only as a flat list of tmux windows. There is no single view that shows who reports to whom, who is busy or waiting, and which messages move between them.

## What Changes

- Add a Claude Code mod, plugin name `firstmate-quarterdeck`, in `mods/quarterdeck` of this repository (captain branch `ross-space`, local only). The captain later moves it to `plugins/firstmate-quarterdeck` of the ai-skills repository (see design, "Layouts").
- Add the `/quarterdeck` command that opens and closes a pane with a 2D "quarterdeck" that fits 50 columns:
  - firstmate station at the top, one deck per second mate stacked below it, each second mate on its own lane from the firstmate, and each worker station under its second mate;
  - one line per station: state mark, short name, age since last report, start of the last report;
  - a 5-line message log.
- Animate each message as a dot with a fading trail that flies one hop along the chain of command: down for an instruction, up for a report.
- Collapse quiet decks to one line by default, with a setting that caps the workers shown per deck instead.
- Read the firstmate records of the main home and every registered second-mate home at the refresh interval (2 seconds by default) through one feed module. The mod is view only: it writes no record, sends no message and changes no window.
- Take the firstmate home from the session working directory (`$.session.cwd()`) when it holds `bin/fm-session-start.sh` and `AGENTS.md`. Otherwise the live pane stays off, one toast warns once per session, and the pane shows `quarterdeck is off: <dir> is not a firstmate home`. (Round 3: this replaced the environment variable `FM_QUARTERDECK_HOME`.)
- Gate the whole mod on the environment variable `FM_QUARTERDECK=1`. Without it, the mod registers no command, starts no timer and draws nothing.
- Set `FM_QUARTERDECK=1` in the `env` block of the local settings file, and enable the plugin in the shared settings file, so a Claude Code session in a trusted folder turns the mod on.
- Replace the static mock data in the current `mods/quarterdeck` with the live feed.

## Capabilities

### New Capabilities
- `quarterdeck`: the live quarterdeck pane: layout, station content, state marks and colors, message flights and log, deck collapse, refresh, the `/quarterdeck` command, and the read-only data feed.

### Modified Capabilities
<!-- None: no existing spec in openspec/specs/. -->

## Impact

- New files under `mods/quarterdeck/` (hooks module, feed module, tests) and `openspec/changes/quarterdeck/`.
- Settings entries: `env` in the local settings file, and the marketplace and plugin registration of `firstmate-quarterdeck` in the shared one (see design, "Layouts").
- No change to firstmate scripts, skills, `AGENTS.md`, or any record format. The mod depends on the current record formats: `state/<id>.meta`, `state/<id>.inbox/` message files (`fm-task-inbox.v1`), `state/<id>.status` lines, and `data/secondmates.md`.
- Needs Claude Code with mods support (installed: 2.1.301). Loaded with `claude --plugin-dir mods/quarterdeck` or the session mod folder.
- Not sent upstream. Contributing it to the firstmate template is a separate captain decision.
