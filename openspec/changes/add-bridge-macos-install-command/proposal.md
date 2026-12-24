## Why

The macOS service of the Bridge installs with a manual list of shell steps. The macOS background items list shows the service as `yarn`, because the plist starts with `yarn`. The plist also holds one fixed node folder, and its `PATH` lacks the Homebrew folder that `bd`, `jq` and `tmux` need.

## What Changes

- Add one command, `apps/firstmate-bridge/bin/fm-bridge-macos`, with the actions `install`, `uninstall`, `status` and `start`, and a symlink `bin/fm-bridge` to it. The plist starts the symlink, so macOS lists the service as `fm-bridge`.
- Change the plist template: the program is the command, and the label, node folder, config path and log folder are tokens that `install` fills in. The `PATH` adds `/opt/homebrew/bin`.
- Replace the manual macOS steps of the app README with the command. A Linux install command is a follow-up.
- Add the capability `bridge-macos-install`. The requirement "Install and uninstall commands" of `add-bridge-launchd-service` moves here, and that change loses it.

## Capabilities

### New Capabilities
- `bridge-macos-install`

### Modified Capabilities
None. The loopback bind of `bridge-runbook` is unchanged.

## Trade-offs

- **A bash script, not a Node script.** It needs no build and no new dependency, and it runs before any `yarn install`. The cost: bash 3.2 syntax, and a test with stubbed `launchctl`.
- **The command name ends in `-macos`, the listed name does not.** The command name says which platform it is for, so a Linux command can sit beside it later. macOS lists a program by its file name, so a symlink `fm-bridge` gives the short name with no second script. A real `sfltool dumpbtm` run shows the symlink name, not the target name.
- **`install` never creates the config.** A copy of the example holds placeholders, and the server refuses to start with them. A service that loops on that error is worse than an install that stops with a message.
- **The node folder is recorded at install.** The service does not search for node at each start. A removed node then gives one clear message in the error log and a fix: run `install` again.
- **Log files carry the label.** Two services on one machine then never share a log file. The names change from `bridge.*.log` to `<label>.*.log`.

## Impact

- Added: `apps/firstmate-bridge/bin/fm-bridge-macos`, the symlink `apps/firstmate-bridge/bin/fm-bridge`, `apps/firstmate-bridge/tests/service-script.test.ts`.
- Changed: the plist template, the app README, and `add-bridge-launchd-service` (two requirements reworded, one moved).
- No server code changes. The files use synthetic paths and names only.
