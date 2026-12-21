## Why

The captain approved the Tasks demo (version 3) and asked for the specs and the development. The Bridge shows the crew, but not the work the crew does. The firstmate backlog and the board items are the task source. This change is step one of two: a read-only Tasks page. Comment threads are step two.

## What Changes

- Add a pure task model to the shared record package (`packages/firstmate-records/src/record-tasks.ts`): a parser of the markdown backlog grammar, a parser of the board recap file, the hold reason decoder and the function that builds the task list. Regenerate both copies.
- Add a read-only tasks read path to the Bridge server: `GET /api/tasks` (the list) and `GET /api/tasks/<key>` (one task). It reads only declared record paths, through the read-only file system.
- Add the optional config key `jiraBase`. The server builds a Jira link only from it and a key of a fixed pattern. The page makes no call to Jira.
- Add the Tasks page and its menu entry: a full-width list grouped by state, a search box, state, Assignee, Tags and "Waiting for you" filters, and a task modal with a main column and a Details bar. The modal has previous and next, `#/tasks/<key>` links, Esc, focus handling and a background scroll lock. Under 900 px it is a full-screen sheet with a collapsible Details block.
- Add synthetic fixtures for the backlog and the recap file, and a runbook section for a local review.

## Capabilities

### New Capabilities
- `bridge-tasks-page`: the read-only tasks read path of the Bridge server and the Tasks page.

### Modified Capabilities
None.

## Impact

- New: `record-tasks.ts` in the package and in both generated copies, `server/tasks/`, `server/routes/tasks.ts`, the Tasks page files under `web/src/`, tests and fixtures.
- Changed: the Bridge config (one optional key), the page list and hash routing, the Bridge README, the Quarterdeck version (its generated copy gains a file).
- The server reads three more record kinds: `data/backlog.md` of each local home, `data/recap.json` of the main home, and `state/<id>.status` and `state/<id>.meta` of a task id. It writes nothing and opens no connection.
- Out of scope: comment threads, a write to the backlog, Jira calls, remote second-mate backlogs, a demo route for the Tasks page.
