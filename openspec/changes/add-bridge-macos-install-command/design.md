## Context

The plist template of `add-bridge-launchd-service` runs `<node-path>/yarn start`. macOS names a background item after the program in `ProgramArguments`, so the list shows `yarn`. The README gives the fill-in as a `sed` line, and the node folder is typed by hand.

## Decisions

1. **The plist runs the symlink `bin/fm-bridge` with the argument `start`.** `start` checks the node folder and then runs `exec yarn start --config <file>`. The migrations still run before the server, and nothing is copied from `package.json`.
2. **Substitution in bash, not `sed`.** A path with `&` or `|` then cannot break the fill. `install` lints a temp copy with `plutil -lint` and moves it into place only when it passes, so a bad fill never replaces a working plist.
3. **A repeated install replaces the job.** `install` calls `bootout` when the label is loaded, waits until the label is gone (`bootout` is asynchronous), then calls `bootstrap`.
4. **Two overrides.** `FIRSTMATE_BRIDGE_LABEL` and `FIRSTMATE_BRIDGE_CONFIG` let a test copy run beside the real service. The plist records the config path, so the service needs no working-directory guess.
5. **The PATH.** The node folder found at install, then `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`, `/bin`. `install` warns when `bd`, `jq` or `tmux` is not on it.
6. **`start` fails loudly.** When the recorded node is gone, `start` prints the path and the fix to stderr and exits 1. `KeepAlive` and `ThrottleInterval` then retry every 5 seconds until `install` runs again.

## Verification

- Vitest runs the command in a temp app folder with a temp `HOME` and stubbed `launchctl`, `plutil` and `yarn`. The real launchd is never touched.
- A real install on a test label and port shows `Name: fm-bridge` in `sfltool dumpbtm`. The symlink keeps its own name there, not the name of its target.

## Out of scope

- A Linux systemd install command, a system daemon, `tailscale serve` or `funnel`, any server code change.
