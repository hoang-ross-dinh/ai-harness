## 1. Filter

- [x] 1.1 `model/crew.ts`: `isMainLine`, and `readStatus` drops main-written lines after the open-decision fold.

## 2. Tests

- [x] 2.1 `tests/main-lines.test.ts`: one test for each phrase, a main line alone, the close that still closes the decision, look-alikes from the mate, and the one-answer reproduction (the down message only).

## 3. Delivery

- [x] 3.1 `plugin.json` to 0.3.5.
- [x] 3.2 The plugin gate: `claude plugin test .` 508 pass and 0 fail across 32 files (10 of the 11 new tests fail without the fix), `attention.test.sh` 47 checks and 0 failed, `layers.test.sh` 149 imports and 0 failed, `claude plugin validate .` exit 0, `tsc -p tsconfig.check.json --noEmit` (typescript 7.0.2) exit 0. Run 2026-12-05.
- [x] 3.3 Archive the change as its own docs commit.
