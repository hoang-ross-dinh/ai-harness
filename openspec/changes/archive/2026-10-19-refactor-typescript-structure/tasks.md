## 1. Safety net and helpers

- [x] 1.1 Share the test helpers in `tests/helpers/`, and remove dead exports.
- [x] 1.2 Add `types.ts` with `import type` only.
- [x] 1.3 Add `tsconfig.check.json` and the `tsc` gate to `npm test`. Add `tests/` to the gate when the helpers are typed.

## 2. Convert and move

- [x] 2.1 Per module: one commit that renames to the final folder as `.ts`, one that adds the types.
- [x] 2.2 `register.js` to `register.ts`, and `hooks.json` to `./register.ts`. Run `claude plugin validate .`.

## 3. Split

- [x] 3.1 Split `layout`, `feed` and `settings`, each with a temporary `export *` shim, then repoint the importers and delete the shim.
- [x] 3.2 Share `emptyHome()` (in `model/`) and the state file names (`data/names.ts`).
- [x] 3.3 Mutation spot-check of the net, then add the journal test (see design).
- [x] 3.4 Split `register.ts`, one extract per commit: blinker, session, flights, poll, settings, commands.

## 4. Guards

- [x] 4.1 Add `claude plugin validate .` and the layer test (`tests/layers.test.sh`) to `npm test`.
- [x] 4.2 Add `tests/journal.test.ts` and the stale-poll tests.

## 5. Settings table

- [x] 5.1 One `SETTINGS` table, one `choose(setting, name)` and a pure settings reducer (`moveRing`), with the journal literals unchanged.

## 6. Close

- [x] 6.1 Rebase onto `origin/master`, run `openspec validate --all`, run the gate.
- [x] 6.2 One live run in a tmux server (130x50, `FM_QUARTERDECK=1`, empty cwd): `/quarterdeck-demo`, `/quarterdeck-settings`, the Legend, Back, Esc on the Legend and Esc on the settings draw and behave as before. Not run live: picking a setting (it writes the real plugin store) and the permission diamond (it needs a firstmate launch).
