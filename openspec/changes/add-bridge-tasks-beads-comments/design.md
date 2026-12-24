## Context

`add-bridge-tasks-page` reads the markdown backlog. Firstmate now keeps its tasks in a beads graph. Each home has a `.tasks.toml`, and a beads home also has a markdown mirror that goes stale when nobody renders it. The captain's comments live in the same graph, in one metadata key of each task, and only the firstmate command `bin/fm-bridge-comments.sh` reads and writes them. Its header is the contract: JSON on stdout, exit codes 0 to 5, comment text on stdin, one Send for each home that posts one message to the home's inbox and wakes the first mate once.

## Goals / Non-Goals

**Goals:** the approved demo (version 4) on real data. The tasks of a beads home come from beads. A comment never leaves the machine except through the script. A web page of another origin cannot add a comment or press Send.

**Non-Goals:** Jira sync, a change to a firstmate script, comments on a remote home, comments written by agents, a stream of task changes.

## Decisions

### D1. A home is a record folder with a backend

A home is the main home or a local route home of `data/secondmates.md`, as in `add-bridge-tasks-page` D2. Remote routes stay skipped: their mirror holds `state/` only, so they have no task and no comment.

The backend of a home is the root `backend` key of `<home>/.tasks.toml`, `beads` or anything else meaning markdown. The Bridge reads no other source of the backend (no environment variable, no user config). The firstmate script reads the same key and refuses a non-beads home with exit 3, so the two cannot disagree.

| Home | Tasks come from | Comments |
|---|---|---|
| beads backend, script present | `bd list` | on |
| beads backend, no executable `bin/fm-bridge-comments.sh` | `bd list` | off, with the note "Comments are off for <home>. Its copy of firstmate is too old…" |
| markdown backend | `data/backlog.md` | off, with the note "Comments are off for <home>. It keeps its tasks in a markdown backlog…" |

The script path is `<home>/bin/fm-bridge-comments.sh`. A home whose firstmate copy lacks the file, or has it without the execute bit, shows no comment box.

### D2. Home id

The id of a home is its second-mate id. The main home has the id `_main`, which no route id can have, because a route id starts with a letter or a digit. A task key is `<mate>:<task-id>` for a second-mate home and the bare task id for the main home, as before. A write route splits the key at the first colon, finds the home among the known homes, and sends the task id to the script, which checks that the task exists. A path never comes from a request: the home folder comes from the config and the parsed routes.

### D3. Beads read

The Bridge runs `bd --readonly list --all --json -n 0` in the home folder with `BEADS_DIR` set to the graph of `[beads] path` (a relative path resolves against the home). The child environment is built by the server: `PATH`, `HOME`, `TMPDIR`, `LANG`, `BD_NO_DEP_TYPE_WARNING=1` and `BEADS_DIR`. The ambient `BEADS_DIR` never reaches the child, because it may name another graph. The call has a 20-second timeout and a 64 MiB output limit. `bd` may print a warning before the JSON, so the parser starts at the first `[`.

A pure mapper turns an issue into the row of the task model, with the rules of the tasks-axi beads backend:

| Task field | Source |
|---|---|
| section | `closed` is Done, `in_progress` is In flight, any other status is Queued |
| kind, repo | `metadata.tasks_axi.kind`, `.repo` |
| hold | `metadata.tasks_axi.hold` (reason, kind, until) |
| priority | `priority`, only when `tasks_axi.priority_set` is true, or when the row has no `tasks_axi` metadata |
| created | `tasks_axi.created`, else the day of `created_at` |
| closed | `tasks_axi.closed`, else the day of `closed_at`, for a Done row |
| deps | `dependencies`, edge `blocks` as `blocked-by`, `parent-child` as `parent`, `discovered-from` as itself |
| links | the `url` of each `tasks_axi.links` entry, appended to the title so the model finds the PR, report and other links as it does in the markdown prose |

A row with `tasks_axi.archived` is dropped. The order is the one tasks-axi uses for its mirror: In flight, Queued, Done, and inside a group by the date field, newest first for In flight and Done, oldest first for Queued. The `bridge_comments` metadata key and the issue body are not part of the payload.

A failed read (no `bd`, a missing graph, a bad exit, text that is not JSON) gives the home no task and puts `<home>.beads` in `errors`. The page then shows its error banner. The Bridge does not fall back to the markdown mirror, because a stale list is worse than an error.

### D4. Task model

`TaskHome` gets an optional `rows` field. `buildTasks` uses it instead of parsing `backlog` when it is set. This is the only change of the shared package, and it needs both generated copies.

### D5. Comment runner

The server runs `<home>/bin/fm-bridge-comments.sh --home <home> <command> <args>` with `execFile` (no shell). The comment text goes on stdin and never in argv. The task id and the comment id are checked against the script's patterns before the process starts. The child environment is the same fixed list as D3 without `BEADS_DIR`: the script sets its own graph. The timeout is 45 seconds, above the 20-second lock wait of the script.

| Script exit | HTTP | Body |
|---|---|---|
| 0 | 200 | the JSON of the script, without `schema` and `ok` |
| 2 bad usage or input | 400 | script message |
| 3 not beads | 409 | fixed message |
| 4 not found | 404 | script message |
| 5 refused by a rule | 409 | script message |
| 1, a timeout or output that is not JSON | 502 | fixed message |

A 409 or 502 body carries `{ error: { code, message } }`. The messages of exit 1 and 3 are fixed because the script puts local paths in them.

### D6. Routes

| Route | Script command |
|---|---|
| `GET /api/tasks/<key>/comments` | `list <id>` |
| `POST /api/tasks/<key>/comments` body `{ text, replyTo? }` | `add <id> [--reply-to <thread>]` |
| `PUT /api/tasks/<key>/comments/<cid>` body `{ text }` | `edit <id> <cid>` |
| `DELETE /api/tasks/<key>/comments/<cid>` | `delete <id> <cid>` |
| `PUT /api/tasks/<key>/threads/<tid>` body `{ status }` | `resolve` or `reopen` |
| `GET /api/homes/<home>/unsent` | `unsent` |
| `POST /api/homes/<home>/send` | `send` |

`GET /api/tasks` returns `{ envId, tasks, homes, errors }`. Each task has its `home` id. A task of a comment home also has `comments: { open, unsent }`. The server gets them with one `list` call for each comment home, in parallel with the task read. WHEN a `list` call fails, the home shows no counts and `errors` names `<home>.comments`.

### D7. Write guard

The existing protection is the identity gate and the loopback bind. Neither stops a web page of another origin from posting to `127.0.0.1` when `devLogin` is set. The settings route parses its body as JSON whatever the content type, so a form post can reach it. The comment routes add one middleware for every method other than GET and HEAD. It refuses with 403 unless all of these hold:

1. The `Origin` header, when present, has the same host as the `Host` header.
2. The `Sec-Fetch-Site` header, when present, is `same-origin` or `none`.
3. The `Content-Type` is `application/json` when a body is sent.
4. The request has the header `X-Bridge-Write: 1`. A page of another origin cannot set it without a preflight, and the server sends no CORS header.
5. WHEN the request has no `Tailscale-User-Login` header (the `devLogin` case), the `Host` is a loopback name. This stops DNS rebinding.

The guard applies to the settings write as well, because it is the same kind of request. The settings client sends the header.

### D8. Comment state and edit rules

A comment shows "Saved" or "Sent" with its time. The page decides Edit and Delete from the `locked` flag of the script, not from the state: a saved comment of an unfinished Send is locked. Delete is offered only for a comment with no reply, as the script rules. Resolve and Reopen change the thread status only and are not part of a Send.

### D9. Send

The header shows one group for each comment home that has at least one unsent comment. WHEN no home has one, a single disabled button "No unsent comments" shows. A press opens a panel that reads `unsent` for that home, so the list is what the script would post. Send calls `send` once. The panel shows the script's answer: WHEN `remaining` is above zero, the panel names that count and says that the next Send posts them. After any answer the page reads the task list again, so the counts are the stored ones.

`send` can finish an earlier unfinished Send first. The `unsent` answer says `pending`, and the panel then says so.

### D10. "Waiting for you"

The demo defines it by the last comment of an agent. The script stores no comment of an agent, so that rule has no data. The rule of `add-bridge-tasks-page` D9 stays: a task outside Done that is held for the captain, or whose board item asks.

### D11. Review demo

A throwaway script outside the repository builds synthetic homes: a beads home with a graph, a markdown home, and a beads home with no comment command. A press of Send in a demo home appends only to the `state/.wake-queue` file of that home, so it cannot reach a real queue. The script is not part of the repository, because it would carry the path of a firstmate checkout.

### D12. Home label

The label of a second-mate home is its id without a trailing `-mate`, so a Send reads "the reef mate" and not "the reef-mate mate". The main home is "first mate". The Send dialog names the same mate in its text.

### D13. Remote homes and the note

The reader skips remote homes, so the page has no "read-only because remote" state. The only homes without a comment box are `not-beads` and `no-script`. The note in the page header says that comments are saved and sent in one message WHERE at least one home has comments on, and says that the task data is read-only otherwise.

### D14. Optimistic writes

A comment call takes 1 to 3 seconds, because the command of the home runs `bd`, and the first release held the form until the call and a read of the thread list had ended. The captain measured more than 2 seconds and asked for less than 0.5 seconds. A write now shows on the page in the same tick as the click, with a Saving mark, and the call runs in the background.

- **Where the state lives.** A small queue outside React (`commentQueue.ts`) holds each running write. The page lays the running writes over the stored threads with one pure function (`applyOps`). The stored threads stay as the server sent them, so a refetch cannot hide a running write. The queue lives for the whole page, so a write ends in the same way when the captain closes the drawer or opens another task.
- **Order.** The queue runs one write at a time for each home. The comments then keep the order of the clicks, and the command of the home takes its lock without a wait. Writes for two homes run at the same time.
- **A write that works.** The queue patches the stored threads and the Send count of the home with the answer of the Bridge, drops the running write one tick later, and starts a read of the task list and of the thread list in the background. The read makes the page exact and nothing waits for it.
- **A write that fails.** The queue removes the running write, keeps the text, and adds an error with the reason. The text goes back to its own box: the new-comment box, the reply box of the thread, or the edit box of the comment. A box that is not drawn gets the text when it is drawn again. A box that holds new text keeps it, and the failed text goes before it, so no text is lost when the captain adds another comment while the first one saves.
- **What a saving comment cannot do.** It has no Edit, Delete or Reply, because the Bridge has no id for it yet. A Send waits for it.
- **Scope.** Edit, Delete, Mark resolved and Reopen use the same queue. This costs no more code, because each one is one more kind of write for the same function. A failed delete or status change restores the old state and shows the reason. A failed edit gives the new text back in the edit box.
- **Cost.** A failed write shows for up to 3 seconds as if it had worked. The failure then shows an error and the text comes back. The alternative of waiting for the Bridge is what the captain refused.

### D15. Markdown display

The captain asked for markdown on show and raw text on edit. The page draws the description, the problem, the context, each comment and each reply from a small reader (`mdparse.ts`) that builds a tree of plain values, and a renderer draws that tree as React elements. No HTML string exists at any step, so raw HTML shows as characters and a link scheme list (`http`, `https`, `mailto`) is the whole link policy. The alternative, a markdown library with an HTML sanitiser, adds a dependency and a second layer that must stay in step. The cost of the own reader is a smaller feature set: no tables, images, nested lists or underscore emphasis. The reader does not parse text over 30000 characters. The edit and compose boxes and the stored text stay raw. The one-line preview of a folded thread stays plain text.

### D16. Description in the task model

A beads issue has a `description`, and the page had no place for it, because the Problem and Context sections come from the board recap. `BacklogTask` and `Task` gain an optional `description`, shown in a Description section above Problem. The earlier rule that the payload holds no issue body is narrowed: only `description` goes out, cut at 20000 characters, because every poll carries it for each task. The description is read-only. The page has no edit for it.

### D17. Comments-off notes

The server words the note of each off home (`offText`) and sends it in the `homes` payload. The 409 answer of a comment route uses the same text, so the page and the API say the same thing. A note names the home, says what is wrong and says what to do, because a bare "no comment command" does not tell the captain which home or which action. The page keeps one fallback line for a home it does not know. The main home is named "the first mate" and any other home by its id.

## Risks / Trade-offs

- **One `bd` process for each read.** A refresh interval of 5 seconds starts one `bd` and one `list` call for each beads home. The first release accepts this. A cache keyed on the graph modification time is the next step.
- **One `list` call for each comment home at each poll.** `GET /api/tasks` adds the counts through the comment command. The cost grows with the number of homes, and the demo showed about 2.7 seconds for four homes.
- **No agent comments.** The page shows the captain's comments only, so a thread has no reply from an agent until firstmate stores them.
- **The script path is a convention.** It depends on every home having its own `bin/`. A home without it shows no comment box, which is safe.
- **A beads read error hides the home.** The list is empty and the banner shows the error. This is deliberate (D3).
