## Duplication map

The table compares the Bridge files (`apps/firstmate-bridge/server/crew/`) with the Quarterdeck files (`plugins/firstmate-quarterdeck/hooks/`) before this change.

| Part | Bridge | Quarterdeck | Same | Different, and why |
|---|---|---|---|---|
| Record types | `types.ts` | `types.ts` | Route, StatusLine, InboxMessage, BusyRecord, Attention, HomeRecords, CrewInput | The Bridge route has `host` and its input has `remote`, for remote mirrors. The Bridge has the crew payload types, because it sends them as JSON. |
| Parsers | `parse.ts` | `model/parse.ts`, `model/records.ts` | The route, meta, status, busy-state and attention parsers, line for line | The Quarterdeck takes `unknown` input (the host gives untyped values), and its inbox message has `schema` and `body`. The Bridge has `checkRoutes` and `parseLink`, for unsafe ids and mirror links. `emptyHome` was in `records.ts`. |
| Reader | `reader.ts` | `data/reader.ts` | The read order, the last-good-text cache per path, the inbox and `handled/` walk, the window list | The Quarterdeck calls `$.fs.exists`, `$.fs.read`, `$.fs.list` and `$.process.run`. It reads a home with no second-mate list as one home (`readSelf`), skips remote routes and checks no route id. The Bridge tells a missing file by `ENOENT`, reports errors, and reads mirrors and `.omitted`. |
| Crew model | `model.ts` | `model/crew.ts` | The state rules (gone, decision, blocked, busy, done), the message list and the main-line filter | The Quarterdeck shows ages as text, has `open`, takes only ship and scout workers with their own kind, shows a remote route as `remote, not shown`, and keeps every message. The Bridge sends `lastAt` and `host`, calls every worker `worker`, keeps 15 messages, and builds remote decks from mirrors. |
| Pane layout | none | `model/box.ts` | none | Only the pane has a text box. It stays in the Quarterdeck. |

The shared package takes the Bridge code as its base, because it is the superset. Each Quarterdeck difference is an option or stays in a Quarterdeck adapter.

## Can an app import the package at run time?

No, for both apps.

- **Quarterdeck.** Claude Code installs a plugin by copying the plugin folder alone into its plugin cache. The installed copy of this plugin holds only its own files and has no `packages/` folder beside it, so an import that leaves the plugin folder fails after install. The layer test also allows only flat files in the four layers.
- **Bridge.** The compiled server has `rootDir: "."` and writes to `dist/server/`, so a file outside the app is outside its build. The app has its own Yarn 1 lockfile and there is no root workspace, and Node does not strip types from a file under `node_modules`.

So the package is the single source, and `scripts/sync.sh` writes a generated copy into each app. A copy file has a first line that names its source and says not to edit it. `sync.sh --check` fails on any drift, and the package tests, the Bridge tests and the Quarterdeck `npm test` run it. A Yarn workspace or a build step for the Bridge would remove its copy, but it does not help the Quarterdeck, so one mechanism for both is simpler.

## Decisions

- **File names.** Each source file is `record-*.ts`, so a copy never has the name of a screen file. The Quarterdeck gets the reader in `hooks/data/` and the rest in `hooks/model/`, which keeps its layer rule: the model imports only the model, and the data layer imports the model.
- **Source limits.** The source imports only its siblings, uses no Node built-in and has only erasable TypeScript syntax. The same text then runs in Node, in the Vite bundle of the Bridge demo and in the mod host.
- **Options.** The reader takes `mirrors`, `checkIds` and `selfHome`. The crew model takes `workerKinds`, `remoteDecks`, `checkIds` and `messageCap`. Each default is the Bridge behavior, so the Bridge passes no options.
- **A file system for each read.** The mod host refuses a hook that stores `$` in an object. So `createRecordReader` returns a read function that takes the file system and the window list on each call. The file system, the window list and the errors stay inside the call, so two calls that overlap never mix them: the pane starts a new poll when one hangs. Only the caches outlive a call. `createReader` binds them once for the Bridge.
- **Missing files.** The reader tells a missing file by the `ENOENT` code. The Quarterdeck adapter calls `$.fs.exists` first and throws that code, so an unreadable file keeps its last text as before.
- **Adapters.** `hooks/model/crew.ts` maps the shared crew to the pane rows (age text, `open`, the worker kind, the `remote, not shown` line). `hooks/data/reader.ts` makes the file system from `$` and drops `remote` from the records.

## Small differences in the Quarterdeck

These differ in code but not on the pane:

- `open` comes from the reason `decision`. It differs from before only for a gone agent with an open decision, and no hook reads `open`.
- An unreadable route home is now missing from the records, not an empty home. The crew model treats both the same.
- The parsed route now has `host`, the inbox message has `schema` and `body`, and `model/parse.ts` exports the extra Bridge parsers.

## Risks

- A person edits a copy by hand. The drift check fails in every test run, and the first line of each copy says where to edit.
- The installed Quarterdeck has no package beside it, so its drift check cannot run there. The check fails and says to run it in the repository.
