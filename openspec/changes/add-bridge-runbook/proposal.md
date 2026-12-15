## Why

The Bridge server is safe to expose only on one assumption: it listens on the loopback address and a forward on the same machine sets the login header. Without a written procedure, an operator can run it in a way that breaks that assumption, or can lose it at the first crash or reboot. The captain needs a runbook that keeps the server up and keeps it behind the forward.

## What Changes

- Add a runbook section to the app README: the placeholders, the local config, a user service that restarts the server, the one forward to the tailnet and the upkeep of the allowlist.
- Add the capability `bridge-runbook`: what the runbook SHALL say and what the server SHALL do at the bind, so that the runbook stays true.
- The runbook is public text. It names a machine, a port, a login and a path only as `<placeholder>` values.

## Capabilities

### New Capabilities
- `bridge-runbook`

### Modified Capabilities
None. The identity gate of the foundation change relies on the loopback bind. This change describes that bind for the operator and does not change the gate.

## Trade-offs

- **A user service, not a system service.** The service runs as the service user and needs linger to survive a logout and a reboot. A system service needs root to install. The runbook names the linger step because the failure is silent.
- **One forward, no public path.** The runbook describes only the tailnet forward. A public tunnel or a wildcard bind would pass the gate to anyone, because the header could then come from a client.

## Impact

- Changed: `apps/firstmate-bridge/README.md` (a new section). No code changes.
- The example config already holds placeholders only.
