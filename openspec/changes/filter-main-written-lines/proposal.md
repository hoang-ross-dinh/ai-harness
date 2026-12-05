## Why

The pane draws every stamped line of a second mate's status log as a message from that mate to the firstmate. The main firstmate also writes lines into that log: the close after a keyed answer, pending-reply alarms and closes, captain-held transfers and paused-overdue lines. The pane shows them as messages the mate never sent. After a keyed answer, the close crosses the real inbox message, and the mate's row shows the answer text as the mate's own last activity.

## What Changes

- The message model skips a status line that the main firstmate's own vocabulary marks as main-written:
  - the verb `captain-held`;
  - the verb `resolved` with text that starts with `answered:` or `pending-reply-resolved:`;
  - the verb `blocked` or `resolved` with a key that starts with `pending-reply-` or `paused-overdue-`.
- The status reader keeps these lines for the open-decision fold, so open and closed decisions stay correct.
- The row takes its last text, its age, its activity and its finished test from the newest line that is not main-written.
- Bump the plugin to 0.3.5.

## Trade-off

The mod depends on firstmate's wording. A rename of one phrase brings the bug back for that phrase. One test for each phrase, with a comment that names the writing script, keeps the risk visible. An authorship tag written by firstmate is the other option and is out of scope.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `quarterdeck-messages`: main-written status lines are no messages.

## Impact

- `plugins/firstmate-quarterdeck/hooks/model/crew.ts`, `tests/main-lines.test.ts` and `plugin.json` (0.3.5). The mod still reads only the records it read before and writes none.
