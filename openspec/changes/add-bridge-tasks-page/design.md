## Context

The approved demo (version 3) drew invented fields. This change reads the real formats, so each field of the page needs a source. Three record kinds hold task data:

- **Backlog.** `data/backlog.md` of a home, written by `tasks-axi` in its markdown grammar. Three sections (`## In flight`, `## Queued`, `## Done`). A task is one bullet `- [ ] <id> - <title> <tags>` (Done: `- [x]`). The trailing tags are `(repo: …)`, `(kind: …)`, `(priority: 0-4)`, `(since YYYY-MM-DD)`, `(merged|reported|done|closed YYYY-MM-DD)`, `(hold: …)`, `(hold-kind: captain|external|load|parked|future)`, `(hold-until: YYYY-MM-DD)`, and the dependency edges `blocked-by: <id>`, `parent: <id>` and `discovered-from: <id>`, each with an optional ` - <reason>`. PR, report and other URLs stay in the title prose. Indented lines below a bullet are its body.
- **Board item.** `data/recap.json` of the main home, schema `fm-recap.v1`. `tasks["<key>"]` holds `summary`, `problem`, `context`, `options`, `questions`, `links` (`ticket`, `mr`, `slack`, `doc`, `report`) and `on_hold`. The key is the task id for the main home and `<mate>:<id>` for a local second-mate home.
- **Agent records.** `state/<id>.status` (the status lines of the worker of a task, which share the task id) and `state/<id>.meta` (the worker exists). The shared reader already parses both.

## Goals / Non-Goals

**Goals:** the read-only list and modal of the approved demo, built on the shared record package, with no write and no outbound call.

**Non-Goals:** comment threads (step two), any write, a Jira call, remote second-mate backlogs, a demo route, a Tasks settings tab.

## Decisions

### D1. The model lives in the shared package, the file reads in the Bridge

`record-tasks.ts` in `packages/firstmate-records/src` holds the pure parsers and the task builder. It imports only its siblings and uses no Node built-in, so it passes the source guard and lands in the Quarterdeck model layer without breaking the layer rule. The Bridge file reads stay in `server/tasks/reader.ts` on the same read-only `Fs` contract as the crew reader. The Quarterdeck gets the copy but does not use it yet, so its version moves to 0.3.7 for the changed plugin content.

### D2. Which homes are read

- The first configured home is the main home. Its backlog rows have no second mate.
- WHEN the main home has `data/secondmates.md`, each local route home is read too, and its rows belong to that second mate (the route id).
- A remote route is skipped: its mirror copies only `state/`, not the backlog. The page does not show remote decks' tasks.
- WHEN the main home has no `data/secondmates.md`, it is one second-mate home named after its folder. This is the `selfHome` rule of the shared reader, so the two readers agree on who owns a home.
- File paths come only from the config and the parsed routes. A request never names a path.

### D3. Task key

Ids can repeat across homes. The key of a task is the board key: the bare id in the main home, `<mate>:<id>` in a second-mate home. The API path and the hash use the key: `#/tasks/<key>`. The server finds a task by comparing the key with the keys of the parsed list.

### D4. Groups

| Group | Rule |
|---|---|
| In flight | the `## In flight` section, not held for the captain |
| Held for the captain | a task outside Done with `hold-kind: captain`, or with a hold and no hold kind |
| Queued | the `## Queued` section, not held for the captain |
| Done | the `## Done` section, whatever its hold tags say |

A hold of another kind (external, load, parked, future) keeps the task in its section group. Its Hold until and Held reason rows still show.

### D5. Details rows and their sources

A row appears only when the task has a value. No empty label is drawn.

| Row | Source | Hidden when |
|---|---|---|
| Status chip | D4 group | never |
| Priority | `(priority: N)`. 0 Highest, 1 High, 2 Medium, 3 Low, 4 Lowest. tasks-axi stores the number without a word, so the words follow the Beads scale where 0 is the most urgent. This is an assumption. | no priority tag |
| Assignee | the owning second mate (D2). WHEN `state/<id>.meta` exists in that home, the worker id shows as small text. | main-home row |
| Type | `(kind: ship)` or `(kind: scout)` | any other kind, or none |
| Repo | `(repo: …)` | no repo tag |
| Tags | **no source.** The backlog has no tag field and the captain dropped the board theme. | always, today |
| Parent | `parent: <id>`, in the same home | no edge, or the parent row is not in the backlog |
| Created | `(since …)`. tasks-axi drops it when it closes a task. | Done tasks, or no tag |
| Updated | the newest `[at=…]` of `state/<id>.status`, else the closed date | neither exists |
| Hold until | `(hold-until: …)` | no hold or no date |
| Held reason | `(hold: …)`, decoded (D7) | no hold |
| Jira | D8 | no ticket key |

The Tags filter follows the same rule: WHERE no task has a tag, the filter is not drawn. The page keeps the tag list and the filter logic, so a later tag source needs no page change.

### D6. Main column sources

| Part | Source |
|---|---|
| Breadcrumb | repo, parent id, task id |
| Problem, Context | board item `problem`, `context`. Empty: "No problem recorded." and "No context recorded." |
| Options | board item `options` (term, means, next). The board `questions` are not drawn in step one. |
| References | MRs: board `mr` links and PR URLs in the title. Docs: board `doc` and `report` links and `data/…/report.md` paths in the title. Chat conversations: board `slack` links. Links: board `ticket` links and other URLs in the title. |
| Linked work items | Blocked by: `blocked-by:` edges. Blocks: the reverse of those edges. Sub-items: rows whose `parent:` names this task. All within one home. `discovered-from:` is not drawn. A target that is not in the backlog (archived or missing) is not drawn. |
| History | the status lines of `state/<id>.status`, newest first, with state, time and text |

A board item with no backlog row is ignored, as the board itself does. The page does not read the board iteration log.

### D7. Hold reason

A stored reason may be `fm-hold-v1:<base64>`. The model decodes it with the same round-trip check as `bin/fm-hold-reason-lib.sh`: it decodes only when re-encoding gives the stored payload and the bytes are valid UTF-8. Otherwise it keeps the stored text. The page shows the text as plain text.

### D8. Jira

- The Jira row appears only when the board item holds a `ticket` link whose code matches `^[A-Z][A-Z0-9]+-[0-9]+$`. The first such link wins.
- The link URL is the config key `jiraBase` (an `https://` prefix) plus the key. It is built on the server. The stored URL of the board link is not used for the Jira row.
- `jiraBase` lives in `bridge.config.yaml`, not in the settings database, because `PUT /api/settings` takes values from a request.
- Without `jiraBase` the row shows the key as plain text.
- The server and the page make no call to Jira.

### D9. "Waiting for you"

The demo defines it by comments, which are step two. Step one defines it from data that exists: a task outside Done that is held for the captain, or whose board item has options or questions. Step two replaces this rule with the comment rule.

### D10. Defaults for the open points of the demo report

| Open point | Decision |
|---|---|
| Tags filter logic | OR: a task matches when it has any selected tag |
| "Unassigned" filter choice | none |
| Narrow breakpoint | the sheet starts at 899 px and below |
| Jira key | only from the task record (D8). The base URL is a Bridge setting, never typed by a request. No Jira call. |
| Priority, Tags, Parent, Created, dependencies | D5 and D6. Tags has no source and is hidden. |
| Search scope | id, title, tags and the second-mate name. Plain substring, case ignored. The worker name is not searched. |

### D11. Refresh

The list query reads again at the `refresh` setting interval. The page has no stream, no pause button and no Live/Demo switch in step one, because it has no demo route. The status line shows the time of the last read.

### D12. Safety

- The server binds `127.0.0.1` only (unchanged). The tasks routes sit behind the same allowlist gate.
- Every text is drawn as React text. Markup in a field shows as plain text.
- A reference URL is drawn as a link only when it is `http://` or `https://`. A local report path is plain text.
- An external link opens in a new tab with `rel="noopener noreferrer"`.
- The payload holds only the fields the page draws. The backlog body is not sent.

## Risks / Trade-offs

- **Sparse modal on a second-mate home.** A second-mate home has no board recap of its own: its items live in the parent's recap file. WHEN the first configured home is a second-mate home, Problem, Context, Options and the board references are empty. The page says so per section. Reading the parent's recap file needs the parent binding and is left for later.
- **Updated is a proxy.** The status file belongs to the worker of the task. A task with no worker yet has no Updated row until it closes.
- **Priority words are assumed.** tasks-axi documents the range 0 to 4, not the words.
- **Done keeps 10 rows.** Older tasks move to `done-archive.md`, which the page does not read. A link to an archived task is not drawn.
