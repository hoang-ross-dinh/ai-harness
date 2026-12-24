## 1. Spec

- [x] 1.1 Write the proposal, the design with the field sources and the open-point defaults, and the delta spec.

## 2. Shared package

- [x] 2.1 Add `record-tasks.ts`: backlog parser, recap parser, hold reason decoder, task builder, list filter helpers stay in the web part.
- [x] 2.2 Test the parsers and the builder with synthetic text.
- [x] 2.3 Regenerate both copies and bump the Quarterdeck version.

## 3. Server

- [x] 3.1 Add the optional `jiraBase` config key with its check.
- [x] 3.2 Add `server/tasks/reader.ts` on the read-only file system, and the routes `GET /api/tasks` and `GET /api/tasks/<key>`.
- [x] 3.3 Add synthetic backlog and recap fixtures with their format checks.
- [x] 3.4 Test the reader and the routes on the fixtures.

## 4. Web

- [x] 4.1 Add the Tasks entry to the page list and route `#/tasks/<key>` to it.
- [x] 4.2 Add the list: groups, search, state chips, Assignee, Tags and "Waiting for you" filters, and the page states.
- [x] 4.3 Add the modal: two columns, Details bar, references, linked work items, history, previous and next, hash links, Esc, focus, scroll lock and the narrow sheet.
- [x] 4.4 Test the filter and search logic, and the page and modal as components.

## 5. Checks and delivery

- [x] 5.1 `yarn test` and `yarn build` (type check) of the Bridge and the package, and the Quarterdeck layer and copy checks.
- [x] 5.2 Add the runbook section for a local review to the Bridge README.
- [x] 5.3 Scan the diff for company data.
- [ ] 5.4 Archive this change when it lands.
