## Why

The Bridge runs only while someone starts it by hand. On a laptop, the owner wants it up after each login with no manual step. The existing runbook covers a systemd user unit and a tailnet forward, and neither fits a macOS laptop that must keep the server on loopback only.

## What Changes

- Add a launchd user agent template for Bridge, `apps/firstmate-bridge/launchd/local.firstmate-bridge.plist.template`.
- Add a macOS section to the app README runbook: install, status, logs and uninstall commands.
- Add the capability `bridge-launchd-service`.
- The files are public text. They name a path, a host or a login only as a placeholder.

## Capabilities

### New Capabilities
- `bridge-launchd-service`

### Modified Capabilities
None. The loopback bind of `bridge-runbook` is unchanged and this change relies on it.

## Trade-offs

- **A user agent, not a daemon.** It runs only while the user is logged in and needs no root. The Bridge reads the user's own firstmate home, so a system daemon adds nothing.
- **A template with tokens, not a ready plist.** launchd does not expand `~` or `$HOME`, so the install fills in absolute paths with `sed`. The alternative is a generator script, which is more code to own.
- **No forward.** This change does not use `tailscale serve` or `funnel`. The page opens on `127.0.0.1` with `devLogin`.

## Impact

- Added: `apps/firstmate-bridge/launchd/local.firstmate-bridge.plist.template`.
- Changed: `apps/firstmate-bridge/README.md` (a new section). No server code changes.
