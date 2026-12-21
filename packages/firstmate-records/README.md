# firstmate-records

The one reader of firstmate home records. The Bridge (`apps/firstmate-bridge`) and the Quarterdeck (`plugins/firstmate-quarterdeck`) read home records only through it.

- `src/record-types.ts`: the record and crew shapes, and the `Fs`, `Windows`, `ReaderOptions` and `CrewOptions` contracts.
- `src/record-parse.ts`: pure parsers of each record kind.
- `src/record-reader.ts`: the reader. It takes a file system with `read` and `list` only, so it cannot write.
- `src/record-crew.ts`: the crew model, a pure function of the records and the time.
- `src/record-tasks.ts`: the task model of the Bridge Tasks page. It parses the markdown backlog, the board recap file and the hold reason, and builds the task list. Pure, no I/O.

Each option defaults to the Bridge behavior. The Quarterdeck passes its own options and keeps its own adapters (`hooks/data/reader.ts`, `hooks/model/crew.ts`).

## Copies

Neither app can import this folder at run time. Claude Code loads a plugin from its own folder only, and the compiled Bridge server has no path to it. So `scripts/sync.sh` writes a generated copy of `src/` into each app:

- `apps/firstmate-bridge/server/crew/records/`
- `plugins/firstmate-quarterdeck/hooks/model/` (types, parse, crew) and `hooks/data/` (reader)

Edit only `src/`, then run `yarn sync`. `sh scripts/sync.sh --check` fails when a copy drifts. The package tests, the Bridge tests and the Quarterdeck `npm test` all run that check.

The source imports only its own files, uses no Node built-in, and has no syntax that type stripping cannot remove, so the same text runs in Node, in a browser bundle and in the Claude Code mod host.

## Commands

```
yarn install
yarn test        # unit tests, then the copy check
yarn typecheck
yarn sync        # write both copies
```
