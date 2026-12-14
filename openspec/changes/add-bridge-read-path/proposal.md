## Why

The Bridge server has a gate but shows nothing. To show the crew of one firstmate environment in a browser, the server must read the same records as the Quarterdeck pane, build the same crew model and push it to clients. The read path must stay read-only: a web view must never widen what can change a firstmate record.

## What Changes

- Add the reader that turns the firstmate records into a crew model: states, open decisions, the stale permission marker, main-written lines and messages. The reader only reads.
- Add the environment endpoint and the environment id that every payload carries.
- Add the crew snapshot and the server-sent event stream that pushes the crew only when it changes.
- The web part does not use the stream in this change. A later change adds the crew view.

## Capabilities

### New Capabilities
- `bridge-record-reader`
- `bridge-environment-endpoint`
- `bridge-live-stream`

### Modified Capabilities
None. Bridge reads the same records as the Quarterdeck mod and follows its README for the meaning of each mark, but it changes no requirement of a `quarterdeck-*` capability.

## Trade-offs

- **The model follows the Quarterdeck wording.** Bridge repeats the firstmate record parsing of the mod (status lines, busy-state records, permission markers, main-written lines). A change of a record format needs a change in both places. One shared package is the other option and is out of scope.
- **Polling, not file watching.** The server reads the records at a fixed interval while a client listens. A watcher would be faster but breaks on network file systems and needs a fallback anyway.

## Impact

- New: the reader, the crew model, the feed, the environment endpoint and their tests under `apps/firstmate-bridge/`.
- The server reads records and writes none. It never sends a message to an agent and never changes a tmux window.
