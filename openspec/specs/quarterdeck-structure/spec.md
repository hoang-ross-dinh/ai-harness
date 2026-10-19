# quarterdeck-structure Specification

## Purpose
TBD - created by archiving change refactor-typescript-structure. Update Purpose after archive.
## Requirements
### Requirement: Layered mod files
The mod files under `hooks/` SHALL sit in the folders `model/`, `data/`, `view/` and `app/`, with `types.ts` and `register.ts` beside them. A file in `model/` SHALL import only `model/` and `types`. A file in `data/` SHALL import only `data/`, `model/` and `types`. A file in `view/` SHALL import only `view/`, `model/` and `types`. `types.ts` SHALL import nothing. Only `register.ts` and the files of `app/` SHALL import `app/`. A file of `app/` MAY import any layer. IF a file breaks the rule, THEN `tests/layers.test.sh` SHALL fail. IF that test finds no import to check, THEN it SHALL fail.

#### Scenario: Upward import
- **WHEN** a file in `model/` imports a file of `view/`, `data/` or `app/`, in any import form
- **THEN** `tests/layers.test.sh` names the file and the layer and exits 1

#### Scenario: The rule holds
- **WHEN** every import follows the rule
- **THEN** `tests/layers.test.sh` prints the count of imports checked and exits 0

