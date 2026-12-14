## Why

The Quarterdeck pane shows the crew of one firstmate environment, but only inside the terminal session that hosts the mod. The captain wants the same view in a browser, on a phone or a second screen, without opening a terminal. A web view must not widen what can reach the firstmate records: it must read them and never write them, and only the captain may open it.

## What Changes

- Add a web app, `firstmate-bridge`, in `apps/firstmate-bridge` of this repository. It is a read-only web dashboard that shows what the Quarterdeck pane shows for one firstmate environment.
- Specify six capabilities, one for each concern of the server. The delta of each capability is in this change:
  1. `bridge-identity-gate`: every route answers 403 unless the request carries an allowlisted login. The server refuses to start with an empty allowlist.
  2. `bridge-record-reader`: the reader that turns the firstmate records into a crew model (marks, collapse of workers into decks, messages, the stale permission marker). The reader only reads.
  3. `bridge-environment-endpoint`: the endpoint that names the environment, and the environment id that every payload carries.
  4. `bridge-live-stream`: the crew snapshot and the server-sent event stream that pushes the crew only when it changes.
  5. `bridge-settings`: the settings store, the settings API, the broadcast of a change and the link between the refresh setting and the poll.
  6. `bridge-runbook`: the loopback bind, the user service with restart, and the tailnet forward.
- The crew-view layout (how the map, the decks and the message box are drawn) is NOT specified here. A later change replaces the first layout, so this change does not freeze it.

## Capabilities

### New Capabilities
- `bridge-identity-gate`
- `bridge-record-reader`
- `bridge-environment-endpoint`
- `bridge-live-stream`
- `bridge-settings`
- `bridge-runbook`

### Modified Capabilities
None. Bridge reads the same records as the Quarterdeck mod and follows its README for the meaning of each mark, but it changes no requirement of a `quarterdeck-*` capability.

## Trade-offs

- **The gate trusts one request header.** The login header is trustworthy only because the server listens on the loopback address alone, so the only way in is through the forward that sets the header. The two requirements stand together: `bridge-identity-gate` and `bridge-runbook` each name the other.
- **The model follows the Quarterdeck wording.** Bridge repeats the firstmate record parsing of the mod (status lines, busy-state records, permission markers, main-written lines). A change of a record format needs a change in both places. One shared package is the other option and is out of scope.
- **Polling, not file watching.** The server reads the records at the refresh interval while a client listens. A watcher would be faster but breaks on network file systems and needs a fallback anyway.

## Impact

- New: `apps/firstmate-bridge/` (server, web part, settings schema and migrations, synthetic fixtures, tests, README with the runbook). No existing file of the plugins changes.
- The server writes only its own database file. It never writes a firstmate record, never sends a message to an agent and never changes a tmux window.
- The server makes no outbound request, and the web part loads nothing from a third-party host.
