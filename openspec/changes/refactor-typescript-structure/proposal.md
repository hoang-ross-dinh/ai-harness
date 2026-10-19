## Why

The quarterdeck mod was written as plain `.js`: 17 flat files, and one 560-line `register.js` with 31 module-level variables, seven jobs and no type check. A change to a setting touched about eight places, and nothing told a new reader which file may import which.

## What Changes

- Convert every mod file and every test to TypeScript (`.ts`), with the `.js` import specifiers the host resolves to `.ts`. `hooks.json` names `./register.ts`.
- Put the files in four layer folders under `hooks/`: `model/`, `data/`, `view/`, `app/`. Shared types are in `hooks/types.ts`.
- Split the large files: `layout` into `width`, `text` and `plan`, `feed` into `parse`, `crew` and `refresh`, `settings` into `legend`, `sample` and `settings-pane`, and `register` into `register.ts` plus eight `app/` files.
- Add a type gate to `npm test` (`tsc` over `hooks/` and `tests/`), `claude plugin validate .`, and a layer test.
- Add a journal test that records the order of host calls.
- Change no behaviour. Every step is its own commit, and every commit keeps the tests green.
- State the layer rule as one requirement of a new `quarterdeck-structure` spec. OpenSpec needs at least one delta per change, and this is the only rule the refactor adds.

## Capabilities

### New Capabilities
- `quarterdeck-structure`: the layer rule of the mod files.

### Modified Capabilities
None. The behaviour in the `quarterdeck-feed` and `quarterdeck-layout` specs is unchanged.

## Impact

- `plugins/firstmate-quarterdeck/hooks/` (moved, split, typed), `tests/` (typed, plus `journal.test.ts` and `layers.test.sh`), `package.json`, `tsconfig.check.json`, `README.md`.
- The plugin version is not bumped.
- A fresh clone needs one mod load before `npm test` (see design).
