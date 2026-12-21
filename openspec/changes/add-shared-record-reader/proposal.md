## Why

The Bridge and the Quarterdeck each have their own copy of the record parsers, the reader and the crew model. The two copies started as one and drift apart with each change: the Bridge reads remote mirrors and checks route ids, and the Quarterdeck does not. The captain decided on one shared record reader for both screens (D6), so that a record format change lands once.

## What Changes

- Add the package `packages/firstmate-records`. It holds the record types, the parsers, the reader and the crew model, and is the single source of that code.
- Give the reader and the crew model options. Each default is the Bridge behavior. The Quarterdeck passes its own options and keeps its own pane shapes, so neither screen changes what it shows.
- Neither app can import the package at run time (see design.md). So `scripts/sync.sh` writes a generated copy of the source into each app, and a check fails when a copy drifts.
- Switch the Bridge to the copy in `server/crew/records/`. Its server keeps the Node file system and the tmux call.
- Switch the Quarterdeck to the copy in `hooks/model/` and `hooks/data/`. Its `hooks/data/reader.ts` and `hooks/model/crew.ts` become adapters to the host and to the pane shapes.
- Archive `smooth-crew-flight` as superseded.

## Capabilities

### New Capabilities
- `shared-record-reader`: one reader of firstmate home records for both screens, its generated copies and their drift check.

### Modified Capabilities
None. Each screen keeps its requirements and its look.

## Impact

- Changed: the Bridge `server/crew/` files, the Quarterdeck `hooks/model/`, `hooks/data/reader.ts` and `hooks/types.ts`, both READMEs, the Quarterdeck `npm test` script and its version (0.3.6).
- New: the package with its own tests and lockfile, one drift test in each app.
- No visible change on either screen, no new file read, no write and no network access.
- Out of scope: remote decks in the Quarterdeck pane, the Bridge Live board, the launchd service.
