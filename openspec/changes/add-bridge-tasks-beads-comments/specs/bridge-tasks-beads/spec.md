## ADDED Requirements

### Requirement: Home backend
The server SHALL read the backend of a home from the root `backend` key of `<home>/.tasks.toml` and from no other source. The server SHALL treat a home as a beads home only WHEN that key is `beads`.

#### Scenario: Beads home
- **WHEN** `<home>/.tasks.toml` has the root key `backend = "beads"`
- **THEN** the server reads the tasks of that home from its beads graph

#### Scenario: Markdown home
- **WHEN** the file is missing, or its root `backend` key is another value
- **THEN** the server reads `data/backlog.md` of that home, as before

#### Scenario: Backend set elsewhere
- **WHEN** the environment or a user config names the beads backend and `<home>/.tasks.toml` does not
- **THEN** the server reads the home as a markdown home

### Requirement: Beads read
WHEN a home is a beads home, the server SHALL read its tasks with `bd --readonly list --all --json -n 0`, run in the home folder, with `BEADS_DIR` set to the graph of `[beads] path` (a relative path resolves against the home folder). The server SHALL build the child environment itself and SHALL NOT pass its own `BEADS_DIR`. The server SHALL NOT write the graph.

#### Scenario: Ambient graph variable
- **WHEN** the server process has `BEADS_DIR` set to another graph
- **THEN** the `bd` child receives the graph of the home

#### Scenario: Warning before the JSON
- **WHEN** `bd` prints text before the first `[` of its output
- **THEN** the server ignores that text and parses the JSON

#### Scenario: Failed read
- **WHEN** `bd` is missing, exits with an error, times out, or prints text that is not JSON
- **THEN** the home has no task and `errors` names `<home>.beads`

#### Scenario: No fallback
- **WHEN** a beads home fails to read and `data/backlog.md` exists in it
- **THEN** the list does not show tasks from that file

### Requirement: Issue mapping
The server SHALL map the state of a beads issue to the task model. A `closed` status is Done, `in_progress` is In flight and any other status is Queued. The kind, repo, hold and links come from `metadata.tasks_axi`. The priority comes from `priority` only WHEN `tasks_axi.priority_set` is true or the issue has no `tasks_axi` metadata.

#### Scenario: State
- **WHEN** issues have the statuses `open`, `in_progress` and `closed`
- **THEN** their tasks are Queued, In flight and Done

#### Scenario: Captain hold
- **WHEN** an open issue has the hold kind `captain`
- **THEN** its task is held for the captain, with the hold reason and the hold-until date

#### Scenario: Priority set by a person
- **WHEN** an issue has `tasks_axi` metadata without `priority_set`
- **THEN** its task has no priority

#### Scenario: Priority of a foreign issue
- **WHEN** an issue has no `tasks_axi` metadata and `priority` 1
- **THEN** its task has priority 1

#### Scenario: Pull request link
- **WHEN** an issue has a `tasks_axi` link of kind `pr`
- **THEN** its task lists that URL as an MR reference

### Requirement: Issue description
The server SHALL carry the `description` of a beads issue to its task as `description`, cut at 20000 characters. The server SHALL leave `description` out of a task whose issue has none.

#### Scenario: Description present
- **WHEN** an issue has the description `# Plan`
- **THEN** its task has the description `# Plan`

#### Scenario: Long description
- **WHEN** an issue has a description of 20050 characters
- **THEN** its task has the first 20000 characters

#### Scenario: Notes and design
- **WHEN** an issue has `notes` and `design`
- **THEN** the task payload holds neither

### Requirement: Issue edges and exclusions
Each `blocks` edge SHALL map to a `blocked-by` dependency, each `parent-child` edge to a `parent` dependency and each `discovered-from` edge to itself. The server SHALL drop an issue whose `tasks_axi.archived` is true. The payload SHALL NOT hold the `notes` or `design` of the issue or its `bridge_comments` metadata.

#### Scenario: Blocked task
- **WHEN** an issue has a dependency of type `blocks` on another issue
- **THEN** its task lists that issue as `blocked-by`

#### Scenario: Archived issue
- **WHEN** an issue has `tasks_axi.archived` set to true
- **THEN** the list has no task for it

#### Scenario: Dependency
- **WHEN** issue B has a `blocks` edge to issue A
- **THEN** task B is blocked by task A and task A blocks task B

#### Scenario: Archived issue
- **WHEN** an issue has `tasks_axi.archived` true
- **THEN** the list does not hold it

#### Scenario: Group order
- **WHEN** the list holds several tasks in one group
- **THEN** In flight and Done tasks are newest first and Queued tasks are oldest first

### Requirement: Comment capability
The server SHALL report for each home whether comments work there. Comments SHALL be on WHEN the home is a beads home and `<home>/bin/fm-bridge-comments.sh` is an executable regular file. Otherwise comments SHALL be off, with the reason `not-beads` or `no-script` and a `note`. The note SHALL name the home, say what is wrong and say what to do. The home of the main mate SHALL be named "the first mate".

#### Scenario: Script missing
- **WHEN** a beads home has no `bin/fm-bridge-comments.sh`
- **THEN** its tasks list, its comments are off with the reason `no-script`, and no comment route runs for it

#### Scenario: Note for a missing script
- **WHEN** the beads home `reef-mate` has no comment command
- **THEN** its note is "Comments are off for reef-mate. Its copy of firstmate is too old: bin/fm-bridge-comments.sh is missing or not executable. Update that home, then reload this page."

#### Scenario: Note for a markdown home
- **WHEN** the markdown home `cove-mate` is listed
- **THEN** its note is "Comments are off for cove-mate. It keeps its tasks in a markdown backlog, and comments need beads. Set backend = "beads" in its .tasks.toml, then reload this page."

#### Scenario: Script not executable
- **WHEN** the file exists without the execute bit
- **THEN** its comments are off with the reason `no-script`

#### Scenario: Markdown home
- **WHEN** a home is a markdown home
- **THEN** its comments are off with the reason `not-beads`

### Requirement: Tasks payload
`GET /api/tasks` SHALL answer `{ envId, tasks, homes, errors }`. Each task SHALL name its home. For a home with comments on, each of its tasks SHALL carry `comments` with the count of open threads and the count of unsent comments. Each entry of `homes` SHALL hold the home id, its label, `comments` as on or off with the reason and the note, and WHEN comments are on the count of unsent comments.

#### Scenario: Counts
- **WHEN** a task has two open threads and one saved comment
- **THEN** its `comments` is `{ open: 2, unsent: 1 }` and its home counts one unsent comment

#### Scenario: Main home id
- **WHEN** the main home has a second-mate list
- **THEN** its tasks have the home id `_main`

#### Scenario: Comment read fails
- **WHEN** the script fails for one home
- **THEN** that home shows no counts, its tasks still list, and `errors` names `<home>.comments`
