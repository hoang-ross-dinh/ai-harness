## 1. Spec

- [x] 1.1 Write the proposal, the design and the delta specs.

## 2. Shared package and server read path

- [ ] 2.1 Let `TaskHome` carry parsed rows, and regenerate both copies.
- [ ] 2.2 Split the home discovery out of the task reader.
- [ ] 2.3 Add the beads reader: the issue-to-row mapper, the read-only `bd` call and the home backend rule.
- [ ] 2.4 Return the home list and the comment counts in `GET /api/tasks`.

## 3. Comment routes

- [ ] 3.1 Add the comment runner for `bin/fm-bridge-comments.sh` with its exit-code map.
- [ ] 3.2 Add the write guard.
- [ ] 3.3 Add the comment routes and the Send routes.

## 4. Web

- [ ] 4.1 Add the comment client and its query keys.
- [ ] 4.2 Add the counts in the list rows and the comment section in the modal.
- [ ] 4.3 Add the Send group in the page header and the confirm panel.

## 5. Checks and delivery

- [ ] 5.1 Test each unit, the routes with a fake comment script, and the beads reader with a fake `bd`.
- [ ] 5.2 Run `yarn test` and `yarn build`, and the package and Quarterdeck copy checks.
- [ ] 5.3 Update the README and add the demo-home builder for review.
- [ ] 5.4 Scan the diff for company data and local paths.
- [ ] 5.5 Archive this change when it lands.
