## ADDED Requirements

### Requirement: Comment commands only
The server SHALL read and change comments only by running `<home>/bin/fm-bridge-comments.sh --home <home>` with `execFile`, without a shell. The server SHALL send the comment text on stdin and SHALL NOT put it in an argument or an environment variable. The server SHALL NOT read or write a beads graph or a firstmate queue for comments.

#### Scenario: Text on stdin
- **WHEN** a client adds the comment "a; echo hi"
- **THEN** the script receives that text on stdin, no argument holds it, and nothing else runs

#### Scenario: Invalid id
- **WHEN** a request names a task id or a comment id that does not match the script patterns
- **THEN** the server answers 400 and does not start the script

#### Scenario: Unknown home
- **WHEN** a request names a home that is not in the home list
- **THEN** the server answers 404 and starts nothing

#### Scenario: Comments off
- **WHEN** a request names a home whose comments are off
- **THEN** the server answers 409 with the reason and the note of that home, and starts nothing

#### Scenario: Command reports no beads graph
- **WHEN** the comment command exits with code 3 for a home that the list shows with comments on
- **THEN** the server answers 409 with the code `not-beads` and a message that names the home and says what to check
- **THEN** the message holds no folder path

### Requirement: Comment routes
The server SHALL offer these routes behind the identity gate: `GET /api/tasks/<key>/comments`, `POST /api/tasks/<key>/comments` with `{ text, replyTo? }`, `PUT /api/tasks/<key>/comments/<id>` with `{ text }`, `DELETE /api/tasks/<key>/comments/<id>`, `PUT /api/tasks/<key>/threads/<id>` with `{ status }` set to `open` or `resolved`, `GET /api/homes/<home>/unsent` and `POST /api/homes/<home>/send`. The server SHALL answer with the JSON of the script without its `schema` and `ok` fields.

#### Scenario: Add a thread
- **WHEN** a client posts `{ "text": "Question" }` to the comments of a task
- **THEN** the server runs `add <id>` and answers 200 with the new comment in a thread with the state `saved`

#### Scenario: Reply
- **WHEN** a client posts `{ "text": "More", "replyTo": "c-1" }`
- **THEN** the server runs `add <id> --reply-to c-1`

#### Scenario: Resolve and reopen
- **WHEN** a client puts the status `resolved`, and later `open`, on a thread
- **THEN** the server runs `resolve` and then `reopen` and does not run `send`

#### Scenario: Empty text
- **WHEN** a client posts an empty text or text that is not a string
- **THEN** the server answers 400 and does not start the script

### Requirement: Script exit codes
The server SHALL map the exit of the script to a status: 0 to 200, 2 to 400, 4 to 404, 5 to 409, and 1, 3, a timeout and output that is not JSON to 502 or 409 as the design table lists. WHEN the script exits with 1 or 3 the server SHALL answer a fixed message that holds no path.

#### Scenario: Locked comment
- **WHEN** the script exits with 5 for an edit of a sent comment
- **THEN** the server answers 409 with the script message

#### Scenario: Missing comment
- **WHEN** the script exits with 4
- **THEN** the server answers 404

#### Scenario: Script failure
- **WHEN** the script exits with 1 and prints a message with a local path
- **THEN** the server answers 502 and the body holds no path

#### Scenario: Timeout
- **WHEN** the script runs longer than its limit
- **THEN** the server stops it and answers 502

### Requirement: Write guard
The server SHALL refuse with 403 each request that is not GET or HEAD and that does not meet all of these: the `Origin` header, when present, names the host of the request; the `Sec-Fetch-Site` header, when present, is `same-origin` or `none`; the content type is `application/json` when a body is sent; the request has the header `X-Bridge-Write: 1`; and a request without `Tailscale-User-Login` has a loopback `Host`. The guard SHALL cover the comment routes and the settings write.

#### Scenario: Other origin
- **WHEN** a request has `Origin: https://other.example.test`
- **THEN** the server answers 403 and runs no script

#### Scenario: Form post
- **WHEN** a request has the content type `text/plain` or a form type
- **THEN** the server answers 403

#### Scenario: No write header
- **WHEN** a request has no `X-Bridge-Write` header
- **THEN** the server answers 403

#### Scenario: Cross-site fetch
- **WHEN** a request has `Sec-Fetch-Site: cross-site`
- **THEN** the server answers 403

#### Scenario: Rebinding host
- **WHEN** a request has no `Tailscale-User-Login` header and the host `rebind.example.test`
- **THEN** the server answers 403

#### Scenario: Same origin
- **WHEN** the page of the Bridge sends the request with its header and a matching origin
- **THEN** the guard lets it pass

### Requirement: Comment section
The task modal SHALL show a Comments section between Linked work items and History WHERE the home of the task has comments on. The section SHALL hold a count of threads, open threads and unsent comments, a box for a new comment, and the threads. Each thread SHALL show its comments, its Open or Resolved chip, a Reply box, and a Mark resolved or Reopen button.

#### Scenario: Empty
- **WHEN** a task has no comment
- **THEN** the section shows the new-comment box and the text "No comments yet"

#### Scenario: Resolved thread
- **WHEN** a thread is resolved
- **THEN** it shows collapsed with its first comment and a Show thread button

#### Scenario: Comments off
- **WHEN** the home of the task has comments off
- **THEN** the section shows no box, and shows the note of the home, which names the home, says what is wrong and says what to do

#### Scenario: Plain text
- **WHEN** a comment text holds markup
- **THEN** the page draws it as characters

### Requirement: Comment state
The page SHALL show a state tag on each comment, as a word and an icon. A comment with the state `saved` SHALL show "Saved". A comment with the state `sent` SHALL show "Sent" and its time. A saved comment that the script marks locked SHALL show "Saved" and the text "Send pending". The Open or Resolved chip SHALL stay separate from the tag.

#### Scenario: Sent
- **WHEN** a comment has the state `sent` and a `sent_at` time
- **THEN** its tag reads "Sent" with that time in local time

#### Scenario: Locked saved
- **WHEN** a saved comment has `locked` true
- **THEN** its tag reads "Saved" with "Send pending", and it has no Edit or Delete

### Requirement: Edit and delete
WHILE a comment is not locked, the page SHALL offer Edit on it. WHILE a comment is not locked and has no reply, the page SHALL offer Delete on it, and a press SHALL ask for confirmation first. The page SHALL NOT offer Edit or Delete on a locked comment.

#### Scenario: Edit
- **WHEN** the captain saves an edited comment
- **THEN** the page sends the new text, shows the mark "edited" and keeps the state Saved

#### Scenario: Cancel edit
- **WHEN** the captain cancels an edit
- **THEN** the old text stays and the focus returns to the Edit button

#### Scenario: Delete asks first
- **WHEN** the captain presses Delete
- **THEN** the page asks "Delete this comment?" with Delete and Keep, and sends nothing yet

#### Scenario: Thread with reply
- **WHEN** a thread has a reply
- **THEN** its root comment has no Delete

### Requirement: Task list counts
Each task row of a home with comments on SHALL show the count of open threads. WHILE a task has unsent comments, the row SHALL show "N unsent" with an icon next to it.

#### Scenario: Unsent count
- **WHEN** a task has 2 saved comments
- **THEN** its row shows "2 unsent"

#### Scenario: No comments
- **WHEN** a task has no comment and its home has comments on
- **THEN** its row shows "0 open"

### Requirement: Immediate writes
WHEN the captain adds, replies, edits, deletes, resolves or reopens, the page SHALL show the result in the same tick, and the call to the Bridge SHALL run in the background. The page SHALL NOT hold the form, the list or the visible result until the call or a read of the comments ends. A new comment or reply SHALL show a Saving mark until the call ends. A comment that is saving SHALL have no Edit, Delete or Reply. The page SHALL run one write at a time for each home, in the order of the clicks.

#### Scenario: New comment
- **WHEN** the captain presses Add comment
- **THEN** the comment shows at once with a Saving mark, the box is empty, and the mark goes when the Bridge answers

#### Scenario: Failed save
- **WHEN** the Bridge refuses a new comment or a reply
- **THEN** the page removes the comment, puts the text back in its box, and shows the reason

#### Scenario: Text typed meanwhile
- **WHEN** a save fails and the box holds new text
- **THEN** the failed text goes before the new text in the box, and no text is lost

#### Scenario: Drawer closed
- **WHEN** a save fails after the captain closed the task or opened another task
- **THEN** the text is in the box and the reason shows when the captain opens that task again

#### Scenario: Old error
- **WHEN** the captain writes to a box again after a failed write of that box
- **THEN** the page drops the old error of that box

#### Scenario: Failed edit, delete or status change
- **WHEN** the Bridge refuses an edit, a delete or a status change
- **THEN** the page restores the old state and shows the reason, and a failed edit gives the new text back in the edit box

### Requirement: Send group
The page SHALL show one group in its header for each home that has comments on and at least one unsent or saving comment. WHILE a home has a saving comment, its Send button SHALL be off and a note SHALL say that Send waits for the comment. The group SHALL show the home name, its place, and a button labelled "Send N comments to the <home> mate". WHEN no home has an unsent comment, the page SHALL show one disabled button "No unsent comments". The page SHALL offer no Send on a single comment.

#### Scenario: Group label
- **WHEN** the home `harbor` has 5 unsent comments
- **THEN** the button reads "Send 5 comments to the harbor mate"

#### Scenario: Suffix of a mate id
- **WHEN** the home `reef-mate` has 1 unsent comment
- **THEN** the button reads "Send 1 comment to the reef mate"

#### Scenario: Main home label
- **WHEN** the main home has 2 unsent comments
- **THEN** the button reads "Send 2 comments to the first mate"

#### Scenario: Nothing unsent
- **WHEN** no home has an unsent comment
- **THEN** the header shows only the disabled "No unsent comments" button

#### Scenario: Comment still saving
- **WHEN** the home `harbor` has a comment that is saving and none that is unsent
- **THEN** the header shows its group with Send off and the text "Waiting for 1 comment to finish saving."

#### Scenario: Send panel while saving
- **WHEN** a comment of the home starts saving while the Send panel is open
- **THEN** the panel turns Send off and says that it waits, and it reads the list again when the saving ends

### Requirement: Confirm panel and send
WHEN the captain presses a Send button, the page SHALL open a panel with the unsent comments of that home read from the script, grouped by task, and SHALL send nothing yet. WHEN the captain presses Send in the panel, the page SHALL call the send route once. WHILE the call runs, the page SHALL ignore Cancel and Escape and show each comment as "Sending".

#### Scenario: Cancel
- **WHEN** the captain presses Cancel or Escape in the panel
- **THEN** the panel closes, every comment stays Saved and the focus returns to the header button

#### Scenario: Success
- **WHEN** the send route answers with the outcome `sent`
- **THEN** the panel closes, the page reads the task list again, and a line reads "Sent N comments to the <home> mate at <time> as one message."

#### Scenario: Failure
- **WHEN** the send route answers an error
- **THEN** the panel stays open with the error, every comment stays Saved, the button reads "Try again", and the header group keeps a failure note until a later send succeeds

#### Scenario: Unfinished earlier send
- **WHEN** the script reports `remaining` above zero
- **THEN** the page says how many comments stay saved for the next Send

#### Scenario: Double press
- **WHEN** the captain presses Send twice in a row
- **THEN** the page calls the send route once

### Requirement: Read-only note
The page SHALL keep a note in the page header that the task data is read-only. WHERE at least one home has comments on, the note SHALL also say that comments are saved with the task and sent to the second mate in one message.

#### Scenario: Note text with comments
- **WHEN** the page draws the header and a home has comments on
- **THEN** the note names the read-only task data and the one-message Send

#### Scenario: Note text without comments
- **WHEN** no home has comments on
- **THEN** the note says that the Bridge reads the task data and changes nothing
