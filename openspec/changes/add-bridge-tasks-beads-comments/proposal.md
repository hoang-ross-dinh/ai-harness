## Why

The captain makes beads the task store of the firstmate fleet, and asks the Bridge to read the tasks from beads and to take his comments on them. A comment must reach the second mate only when the captain presses Send, once for each home, so a comment never wakes the mate by itself. PR 21 shipped the read-only Tasks page on the markdown backlog. This change includes that page and adds the beads read path and the comment flow of the approved demo (version 4).

## What Changes

- Read the tasks of a home that selects the beads backend from its beads graph, through `bd`, read-only. A home that selects the markdown backend keeps the markdown reader.
- Add the home list to the tasks payload: for each home, its name, its backend, whether comments work there, and its count of unsent comments.
- Add comment routes to the Bridge server: list, add, edit, delete, resolve, reopen, and one Send for each home. Each route runs the firstmate command `bin/fm-bridge-comments.sh` of that home with the comment text on stdin. The Bridge never reads or writes a beads graph or a firstmate queue for comments.
- Add a guard for every write route: a request from another origin, a form post, or a rebinding host is refused.
- Add the comment UI of the demo: the comment section in the task modal, the state tag (Saved or Sent), edit and delete of a saved comment, the counts in the task list, the Send group in the page header and the confirm panel.
- Add an optional field on the shared task model so a reader that has parsed rows can skip the markdown parser. Regenerate both copies.

## Capabilities

### New Capabilities
- `bridge-tasks-beads`: the beads read path and the per-home comment capability.
- `bridge-task-comments`: the comment routes, the write guard and the comment UI with its Send flow.

### Modified Capabilities
None. This change supersedes parts of `add-bridge-tasks-page` (D2 home reading for beads homes, D9 "Waiting for you", the read-only note). See the design.

## Impact

- New: `server/tasks/beads.ts`, `server/tasks/homes.ts`, `server/comments/`, `server/guard.ts`, the comment components under `web/src/`, tests, fixtures, a demo-home builder script for review.
- Changed: `server/tasks/reader.ts`, `server/routes/tasks.ts`, `server/app.ts`, the shared task model (one optional field), the Tasks page and modal, the Bridge README.
- The server starts two kinds of process: `bd` (read-only list) and `bin/fm-bridge-comments.sh` of a home. It calls no network service.
- Out of scope: Jira sync, a change to a firstmate script, comments on a remote home, comments written by agents.
