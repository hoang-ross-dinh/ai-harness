## Context

The Claude Code mods runtime strips types from each `.ts` file and does not type-check. Imports are written with the `.js` specifier and resolve to the `.ts` file. Subfolders load. `hooks.json` must name `./register.ts` literally. The plugin test sandbox has no file system, no dynamic `import()` and no import except relative files and `claude-code`.

## Decisions

1. **Layers.** `model/` is pure: it imports `model/` and `types`. `data/` reads and mocks records: it imports `data/`, `model/` and `types`. `view/` draws and animates: it imports `view/`, `model/` and `types`. `app/` is the one stateful layer (timers, the session, handlers) and may import any layer. Only `register.ts` and the files of `app/` import `app/`. `types.ts` imports nothing. The arrows are `app -> view -> model` and `app -> data -> model`.
2. **Layer test.** `tests/layers.test.sh` reads each import specifier (`from`, side-effect `import` and dynamic `import()`, single or double quotes) and fails on an upward import or on a scan that found no import. It is a shell script and has its own exit code in `npm test`, because the plugin test sandbox cannot read files.
3. **Type gate.** `tsconfig.check.json` extends the base that Claude Code writes to `.claude-plugin/types/tsconfig.json`, and adds `verbatimModuleSyntax`, `erasableSyntaxOnly` and `allowImportingTsExtensions`. `npm test` runs `npx -y -p typescript@7.0.2 tsc -p tsconfig.check.json --noEmit`. The compiler is pinned. The base config is **not** pinned: it comes from the installed Claude Code, and an upgrade of Claude Code can change what the gate reports.
4. **Clean-clone precondition.** The generated base is not in git (it is ignored). On a fresh clone, run one mod load first (`claude --plugin-dir .`). Without it, `npm test` prints a line that says so and exits 1, instead of 291 compiler errors.
5. **Settings.** `app/settings-table.ts` holds the five settings (store key, key prefix, parser, fallback). `moveRing` is the pure step that follows the ring, `choose(setting, name)` saves and applies a choice, and `session.saved` and `session.picked` hold the values. The order of store reads in `session.start` and the order inside `choose` are the ones of the old handlers: the journal literals did not change.
6. **Refresh lives in `model/`.** `model/refresh.ts` holds the pure choices (names, milliseconds, parsers). The stateful interval code (the poll timer) is in `app/poll.ts`.
7. **`session` is one record.** The 31 module-level variables of `register.js` are fields of one `session` object in `app/session.ts`. It stays a module singleton, as the variables were, so one mod load shares it as before. Follow-up, not built here: a `createSession()` called from `register()`, with a reset used by `session.start`, would give each test fresh state.
8. **Order of awaits is kept.** The same-tick legend open and settings close, the poll, the frame timer and the blink timers moved whole, with no await added or removed. Functions that take `$` and are used across files are function declarations, because the host follows `$` across files only into those.
9. **Journal test.** `tests/journal.test.ts` logs the entry and the result of every host hook of three short sequences (live pane, settings and legend, demo). It compares the count and a hash with literals in the file. The test sandbox cannot read files, so the expected values are literals: change them only with an intended change of the order of host calls.
10. **Extract order.** `settings` is extracted before `commands`, because the commands call its functions. `frame` and `startFrames` live in `app/poll.ts`, because `frame` calls `stopPolling` and `flights.ts` must not import the poll.

## Mutation spot-check (step 7b)

Each mutation was a scratch edit of `hooks/app/`, reverted with `git checkout`. "342 tests" is the suite before the journal test, "347 tests" the suite with it.

| Mutation | 342 tests | 347 tests (with journal) |
|---|---|---|
| `await` before the legend `ui.open` (and the close awaited first) | fails (legend test) | fails |
| `backFromLegend` awaits the close before the open | fails (recorder test) | fails |
| `await Promise.resolve()` before the legend open only (M3) | passes | fails (settings journal) |
| `stopPolling` no longer clears `demo` (M4) | passes | fails (demo journal) |
| extra `await $.clock.now()` in `poll` (M5) | passes | fails (live and demo journals) |
| extra `await $.clock.now()` in the blink timer (M6) | passes | fails (all three journals) |
| busy cleared without the `seq === mine` guard (M7) | passes | fails (late end of a hung poll) |
| `await Promise.resolve()` in `poll` or the blink timer | passes | passes: a pure microtask in a sequential chain changes no host call |

## Results

- Tests: 341 at `ab1d187`, 354 now (one legend same-tick test, three journals, two stale-poll tests, five settings-table tests, a refused-write test and a null-prototype test).
- Lines with `as never`, `as any` or `any` in `hooks/` and `tests/`: 340 at `ab1d187`, 411 after the type gate took in the tests, 307 now (the new tests add some).
- Gate on every commit: `claude plugin test .`, `claude plugin validate .`, `sh tests/attention.test.sh`, `sh tests/layers.test.sh`, `openspec validate --all`, `tsc`.
- A journal of 7723 host calls was identical before and after the `register` split (group 2 review).

## Follow-ups (not built here)

- `createSession()` called from `register()`, with a reset used by `session.start`, so each test gets fresh state.
- The `settingsPane` call in `register.ts` spells every pane prop on one long line. A pane built from the `SETTINGS` table would make a sixth setting one table entry plus its row.
- `app/settings-table.ts` is pure but sits in `app/`, because it imports view constants and the `Saved` type of `session.ts`. Moving `Saved` and `Picked` to `types.ts` would let the table move to `view/`.
- The parsers of the table are typed as `string | null`, so a few casts remain in `loadSetting`, `applySetting` and `ring`. A typed parse per setting would remove them.
