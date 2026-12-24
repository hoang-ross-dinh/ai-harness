## ADDED Requirements

### Requirement: Task read path
The Bridge server SHALL answer `GET /api/tasks` with `{ envId, tasks, errors }` and `GET /api/tasks/<key>` with `{ envId, task }`. The server SHALL build the tasks from the backlog of each local home, the board recap file of the main home and the status and meta records of each task id, through the shared record package. The server SHALL NOT write a file, start a process or open a connection for these routes.

#### Scenario: List
- **WHEN** a client sends `GET /api/tasks`
- **THEN** the server answers 200 with every backlog task of the main home and of each local second-mate home, and with the records it could not read in `errors`

#### Scenario: One task
- **WHEN** a client sends `GET /api/tasks/<key>` for a key of the list
- **THEN** the server answers 200 with that task and its details

#### Scenario: Unknown key
- **WHEN** a client sends `GET /api/tasks/<key>` for a key that is not in the list
- **THEN** the server answers 404 and reads no path built from the key

#### Scenario: Remote route
- **WHEN** `data/secondmates.md` holds a remote route
- **THEN** the list holds no task of that route

#### Scenario: Home without a second-mate list
- **WHEN** the main home has no `data/secondmates.md`
- **THEN** the server reads that home as one second-mate home named after its folder

#### Scenario: Unreadable backlog
- **WHEN** a backlog file exists but cannot be read
- **THEN** `errors` names that file and the other homes still list their tasks

### Requirement: Task fields
The server SHALL return only the fields the page draws. The server SHALL derive each field from a record field and SHALL leave a field out when its record field is absent.

#### Scenario: Held for the captain
- **WHEN** a task outside Done has `hold-kind: captain`
- **THEN** its state is held for the captain

#### Scenario: Other hold kind
- **WHEN** a task in Queued has `hold-kind: parked`
- **THEN** its state is queued and its hold reason is returned

#### Scenario: Encoded hold reason
- **WHEN** a hold reason is `fm-hold-v1:` followed by valid base64 of UTF-8 text
- **THEN** the returned reason is the decoded text

#### Scenario: Malformed hold reason
- **WHEN** a hold reason starts with `fm-hold-v1:` and its payload does not decode
- **THEN** the returned reason is the stored text

#### Scenario: Done task
- **WHEN** a task is in Done
- **THEN** it has no created date

#### Scenario: Backlog body
- **WHEN** a task has indented body lines
- **THEN** the payload does not hold them

### Requirement: Jira link
WHERE the config holds `jiraBase`, the server SHALL build the Jira URL from `jiraBase` and the ticket key. The server SHALL return a Jira key only for a board `ticket` link whose code matches `^[A-Z][A-Z0-9]+-[0-9]+$`. The server and the page SHALL make no call to Jira.

#### Scenario: Key with a base
- **WHEN** the board item has a ticket link with the code `DEMO-30` and `jiraBase` is `https://jira.example.test/browse/`
- **THEN** the task has the Jira key `DEMO-30` and the URL `https://jira.example.test/browse/DEMO-30`

#### Scenario: Key without a base
- **WHEN** the board item has a ticket link with a valid code and the config has no `jiraBase`
- **THEN** the task has the Jira key and no Jira URL

#### Scenario: Code of another pattern
- **WHEN** the board item has a ticket link with the code `demo-30`
- **THEN** the task has no Jira key

#### Scenario: Bad base
- **WHEN** `jiraBase` does not start with `https://`
- **THEN** the server refuses to start and names the key

### Requirement: Tasks page entry
The page list SHALL hold a "Tasks" entry below "Crew Map" with the route `#/tasks`. The Tasks page SHALL draw in the Bridge shell with the same header, menu and card layout as the Crew Map page. The page SHALL show a note that the task data is read-only.

#### Scenario: Menu
- **WHEN** the app draws
- **THEN** the menu shows "Crew Map" and then "Tasks"

#### Scenario: Task hash routes to the page
- **WHEN** the hash is `#/tasks/<key>`
- **THEN** the app draws the Tasks page and not the Crew Map

### Requirement: Task list
The page SHALL draw the task list at the full width of the card. The page SHALL group the tasks under In flight, Held for the captain, Queued and Done, in that order, with the count in each group heading. The page SHALL show for each row the id, the title, the state as a word, the type, the repo, the tags and the second mate.

#### Scenario: Groups
- **WHEN** the list has tasks in all four states
- **THEN** the groups appear in the order In flight, Held for the captain, Queued, Done, each with its count

#### Scenario: Row
- **WHEN** a row draws a task with a type, a repo and a second mate
- **THEN** the row shows the id, the title, the state word, the type, the repo and `mate <name>`

### Requirement: Search and filters
The page SHALL show a search box with the accessible name "Search tasks", state chips, an Assignee filter, a Tags filter and a "Waiting for you" filter. The list SHALL show only the tasks that match all active filters and SHALL keep the grouping by state.

#### Scenario: Search
- **WHEN** the user types text in the search box
- **THEN** the list shows only the tasks whose id, title, any tag or second-mate name contains the text, ignoring case, and the field keeps focus

#### Scenario: Clear search
- **WHEN** the user selects the clear button of the search box
- **THEN** the field is empty, the list shows again and focus moves to the field

#### Scenario: Assignee filter
- **WHEN** the user opens the Assignee filter
- **THEN** it lists "All second mates" and each second mate of the data, and no worker and no "Unassigned" choice

#### Scenario: Assignee selected
- **WHEN** the user selects a second mate in the Assignee filter
- **THEN** the list shows only the tasks of that second mate

#### Scenario: Tags filter
- **WHEN** the user selects two tags
- **THEN** the list shows the tasks that have at least one of them

#### Scenario: No tag in the data
- **WHEN** no task has a tag
- **THEN** the page draws no Tags filter

#### Scenario: State chip
- **WHEN** the user toggles a state chip on
- **THEN** the list shows only the tasks of the selected states

#### Scenario: Waiting for you
- **WHEN** the user toggles "Waiting for you" on
- **THEN** the list shows only the tasks outside Done that are held for the captain or whose board item has options or questions

#### Scenario: No match
- **WHEN** the search and the filters match no task
- **THEN** the page says so, shows the search query when there is one and offers "Clear filters and search"

#### Scenario: Escape in a filter menu
- **WHEN** the user presses Escape while a filter menu is open
- **THEN** the menu closes and the menu button takes focus

### Requirement: Task modal
The modal SHALL show a main column and a Details bar. The main column SHALL show the breadcrumb, the title, Problem, Context, Options, References, Linked work items and History, in this order. The breadcrumb SHALL show the repo, the parent id when the task has a parent, and the task id.

#### Scenario: Section order
- **WHEN** the modal shows a task
- **THEN** the sections appear in the order Problem, Context, Options, References, Linked work items, History

### Requirement: Details bar
The Details bar SHALL show a read-only status chip with a word and an icon, then the rows Priority, Assignee, Type, Repo, Tags, Parent, Created, Updated, Hold until, Held reason and Jira, in this order. The Details bar SHALL show a row only when the task has a value for it.

#### Scenario: Row only with a value
- **WHEN** a task has no second mate, no hold and no Jira key
- **THEN** the Details bar has no Assignee, Hold until, Held reason or Jira row

#### Scenario: Worker
- **WHEN** a worker record exists for the task
- **THEN** the Assignee row shows the second mate and the worker id as small secondary text

#### Scenario: Type tooltip
- **WHEN** the Type label takes hover or keyboard focus
- **THEN** a tooltip says "ship: a code change delivered as a PR. scout: an investigation that delivers a report."

#### Scenario: References groups
- **WHEN** a task has no Chat conversation
- **THEN** the References section shows the groups MRs, Docs, Chat conversations and Links, and the Chat group says that it is empty

#### Scenario: Reference with a URL
- **WHEN** a reference has an `http` or `https` URL
- **THEN** it is a link that opens in a new tab with `rel="noopener noreferrer"`

#### Scenario: Local report
- **WHEN** a doc reference is a local file path
- **THEN** the page shows the path as plain text

#### Scenario: No options
- **WHEN** the task has no options
- **THEN** the Options section says that the task has no options

#### Scenario: Linked work items
- **WHEN** another task names this task with `blocked-by:`
- **THEN** this task lists it under Blocks, and the other task lists this one under Blocked by

#### Scenario: No linked work item
- **WHEN** the task has no linked work item
- **THEN** the section says that the task has no linked work items

#### Scenario: Missing target
- **WHEN** a `blocked-by:` or `parent:` edge names a task that is not in the backlog
- **THEN** the page does not draw that item or that Parent row

#### Scenario: Jira row
- **WHEN** the task has a Jira key and a URL
- **THEN** the Jira row shows only the key, as a link that opens in a new tab with `rel="noopener noreferrer"`, and no Jira status

#### Scenario: Markup
- **WHEN** a field holds `<b>text</b>`
- **THEN** the page shows the characters `<b>text</b>`

### Requirement: Modal navigation and hash links
WHEN the modal opens, the page SHALL set the hash to `#/tasks/<key>` and SHALL move focus into the modal. WHEN the modal closes, the page SHALL set the hash to `#/tasks` and SHALL focus the row of the task.

#### Scenario: Open from a row
- **WHEN** the user clicks a task row
- **THEN** the modal shows that task and the hash is `#/tasks/<key>`

#### Scenario: Close
- **WHEN** the user presses Escape or selects Close
- **THEN** the modal closes, the hash is `#/tasks` and the row of the task has focus

#### Scenario: Load with a task hash
- **WHEN** the page loads with `#/tasks/<key>` and the task exists
- **THEN** the modal shows that task

#### Scenario: Load with an unknown task
- **WHEN** the page loads with `#/tasks/<key>` and no task has that key
- **THEN** the page shows the list and sets the hash to `#/tasks`

#### Scenario: Previous and next
- **WHEN** the user selects Next or presses the Right arrow key outside a text field
- **THEN** the modal shows the next task of the visible list, and the position reads "Task <n> of <total>"

#### Scenario: Linked item
- **WHEN** the user selects a linked work item, the Parent chip or the parent breadcrumb link
- **THEN** the modal shows that task, the hash is `#/tasks/<key>` and the title has focus

#### Scenario: Row keys
- **WHEN** the user presses the Down or Up arrow key on a row
- **THEN** focus moves to the next or previous row

### Requirement: Modal scroll lock
WHILE the modal is open, a scroll inside the modal SHALL NOT change the scroll position of the list or the page behind it. WHEN the modal closes, the page SHALL restore the list to the scroll position it had when the modal opened. WHILE the window is 900 px wide or more, the modal body and the Details bar SHALL each scroll on their own.

#### Scenario: Restore
- **WHEN** the list is scrolled to 300 px, a modal opens and then closes
- **THEN** the list is at 300 px

### Requirement: Narrow sheet
WHILE the window is 899 px wide or less, the modal SHALL fill the window as a sheet, the Details bar SHALL appear below the title, the Details list SHALL be hidden by default and the status chip SHALL stay visible. WHILE the window is 900 px wide or more, the Details toggle SHALL be hidden and the Details list SHALL be visible.

#### Scenario: Toggle
- **WHEN** the user selects the Details toggle on a narrow window
- **THEN** the Details list shows and the toggle has `aria-expanded="true"`

### Requirement: Page states
WHILE the first read runs, the page SHALL show a loading state with a status role and no list. IF the home has no task, THEN the page SHALL show an empty state that says no task exists. IF the read fails, THEN the page SHALL show an error with the failed record names and a Retry button. WHEN a backlog changes on disk, the page SHALL show the change within the refresh interval.

#### Scenario: Loading
- **WHEN** the first read has not answered
- **THEN** the card shows an element with the `status` role and no task row

#### Scenario: Error
- **WHEN** the read fails
- **THEN** the card shows the error, the record names and a Retry button that reads again
