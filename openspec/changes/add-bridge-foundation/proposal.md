## Why

The Quarterdeck pane shows the crew of one firstmate environment, but only inside the terminal session that hosts the mod. The captain wants the same view in a browser. Before any record is read or shown, the web app needs a door that only the captain can pass. This change adds the app skeleton and that door.

## What Changes

- Add a web app, `firstmate-bridge`, in `apps/firstmate-bridge` of this repository. This change holds only the foundation: the server and web skeletons, the identity gate, the config check (a YAML file with `--config`, `--port` and `--host-label` flags) and synthetic fixtures.
- Add the capability `bridge-identity-gate`: every route answers 403 unless the request carries an allowlisted login. The server refuses to start with an empty allowlist or a placeholder value. The server makes no outbound request.
- Later changes add the read path, the crew view, the settings and the runbook. This change reads no firstmate record.

## Capabilities

### New Capabilities
- `bridge-identity-gate`

### Modified Capabilities
None.

## Trade-offs

- **The gate trusts one request header.** The login header is trustworthy only on one assumption: the server listens on the loopback address alone, so the only way in is through a forward that sets the header. The server fixes the loopback address in code. The deployment that provides the forward is described by a later change.

## Impact

- New: `apps/firstmate-bridge/` (server skeleton, web skeleton, config check, synthetic fixtures, tests, README). No existing file of the plugins changes.
- The server makes no outbound request, and the web part loads nothing from a third-party host.
