## 1. Spec

- [x] 1.1 Write the proposal, the design and the delta specs.

## 2. Shared package and server read path

- [x] 2.1 Let `TaskHome` carry parsed rows, and regenerate both copies.
- [x] 2.2 Split the home discovery out of the task reader.
- [x] 2.3 Add the beads reader: the issue-to-row mapper, the read-only `bd` call and the home backend rule.
- [x] 2.4 Return the home list and the comment counts in `GET /api/tasks`.

## 3. Comment routes

- [x] 3.1 Add the comment runner for `bin/fm-bridge-comments.sh` with its exit-code map.
- [x] 3.2 Add the write guard.
- [x] 3.3 Add the comment routes and the Send routes.

## 4. Web

- [x] 4.1 Add the comment client and its query keys.
- [x] 4.2 Add the counts in the list rows and the comment section in the modal.
- [x] 4.3 Add the Send group in the page header and the confirm panel.

## 5. Checks and delivery

- [x] 5.1 Test each unit, the routes with a fake comment script, and the beads reader with a fake `bd`.
- [x] 5.2 Run `yarn test` and `yarn build`, and the package and Quarterdeck copy checks.
- [x] 5.3 Update the README. The demo-home builder is a throwaway script outside the repository, so no firstmate path or home lands in a public tree.
- [x] 5.4 Scan the diff for company data and local paths.
- [ ] 5.5 Archive this change when it lands.

## 6. Markdown display (captain review)

- [x] 6.1 Carry the beads `description` into the task model and regenerate both package copies.
- [x] 6.2 Add the markdown reader and its renderer, and draw the description, problem, context, comments and Send dialog with it.
- [x] 6.3 Test the reader, the HTML and link safety, and the places that use it.
- [x] 6.4 Update the README and the specs.

## 7. Immediate writes (captain review)

- [x] 7.1 Add the write queue, the pure overlay of running writes, and the per-home order.
- [x] 7.2 Draw the Saving mark, return a failed text to its own box, and show the reason.
- [x] 7.3 Make Send wait for a saving comment.
- [x] 7.4 Test the queue with a fake fetch, and measure click to visible on the demo.
- [x] 7.5 Update the README and the specs.
