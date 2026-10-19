## Context

- Firstmate exports `FM_TASK_INBOX=<home>/state/<id>.inbox` into every launch: ship, scout and secondmate, fresh or relaunch (`bin/fm-spawn.sh`, "Every launch also exports the absolute path of this task's steering inbox"). Second mates therefore have the same variable. No other variable is needed.
- Firstmate's busy hooks (`claude-hook` adapter) record only `UserPromptSubmit`, `Stop`, `StopFailure` and `SessionEnd`. A permission prompt inside a turn changes nothing in `busy-state`.

## Decisions

1. **Marker path**: `"$FM_TASK_INBOX.attention"`, that is `state/<id>.inbox.attention`. It sits beside the inbox directory, in the home of the agent that owns the inbox, so the reader finds it by the same id as `<id>.meta`.
2. **Marker format**: three `key=value` lines, `at=<epoch seconds>`, `session=<session_id>` and `message=<one line, at most 200 characters, JSON escapes decoded>`. A marker with no numeric `at` is ignored.
3. **Hook script**: POSIX `sh`, no `jq`. It matches `notification_type` itself, so a wrong matcher cannot write a marker. It writes a temp file `<marker>.<pid>` beside the marker and renames it over the marker, so a reader never sees a short write. It acts only on an absolute `FM_TASK_INBOX`, prints nothing (stderr included) and exits 0. The usual clear, with no marker, spawns no process.
4. **Staleness**: the reader ignores a marker whose `at` is older than the last activity of the agent: the newest of the busy-state `ts` (a record of the armed `busy_gen`) and the `at` of every status line. It also ignores the marker when the last status line is `done`, `failed` or `cancelled`. A time that is no safe integer is no time. A clear hook that failed cannot leave a permanent `◆`, because the next prompt or status line is newer.
5. **Row**: the agent gets `reason: 'permission'`, the age of the marker, and the text `permission: <message>`. An open `needs-decision` keeps the reason `decision` and its own text.
6. **Order of the mark** is unchanged: stopped, waiting, working, idle.

7. **Who clears (review F1, group 2 review F1)**: the marker holds `session=<session_id>` and `agent=<agent_id>` (empty for the main agent). `clear` removes it only when the `session_id` and the `agent_id` of the hook equal them. Another session, a subagent clearing the parent's prompt, and the parent clearing a subagent's prompt all leave the marker. A subagent's own `PostToolUse` clears its own prompt at once. Accepted residual: a parallel tool of the same agent that finishes while a second prompt waits clears the marker early. The next `Notification` writes it again.
8. **Denied or failed prompt (review F2)**: the hooks `PostToolUseFailure`, `PermissionDenied`, `StopFailure` and `SessionEnd` also run `clear`, beside `PostToolUse`, `UserPromptSubmit` and `Stop`. The reader's age rule (decision 4) is the backstop for any path that fires none of them. The live run probes a denial.

9. **Row text**: the message loses its lead `Claude needs your permission` (and ` to use `) and is cut at 200 characters, so the row reads `permission: Bash`. The live Claude Code (2.1.302) sends the bare message `Claude needs your permission`, so the row then reads `permission`. The reader drops the cached text of a marker when a read of it fails (`dropOnFail`), unlike the busy-state, which keeps its last text: a stale yellow `◆` is worse than a missed one.

## Delivery findings (Claude Code docs, fetched 2026-10-18)

- Plugin command hooks live in `hooks/hooks.json` under a top-level `hooks` key. The same file may hold `modules` (mods reference, Files table). `claude plugin validate` accepts both in one file.
- `Notification` supports the matcher `permission_prompt`. Its stdin carries `notification_type`, `message`, `session_id`. Exit codes of Notification hooks are ignored.
- A hook process inherits the parent environment, so `FM_TASK_INBOX` exported by the launch reaches the hook.
- A plugin enabled in `~/.claude/settings.json` runs its hooks in every session. A project can override the user value (user `false`, project local `true`).
- Enabling at user level is safe for the pane: the mod stays gated by `FM_QUARTERDECK=1` and the firstmate-home rule, and the hook script does nothing without `FM_TASK_INBOX`.
- The captain's `~/.claude/settings.json` already registers the marketplace `hoang-ai-skills` (git, `git@gitlab.com:ross-dinh/ai-skills.git`) and has `teams@hoang-ai-skills: true`. The one-line setting is `"firstmate-quarterdeck@hoang-ai-skills": true` in `enabledPlugins`. The installed copy is version 0.1.0 and the cache is keyed by version, so `plugin.json` is now 0.2.0 (the marketplace entry carries no version). The hook only runs after this branch reaches the remote the marketplace clones and the plugin updates.
- Live run (Claude Code 2.1.302, interactive session in tmux with `--plugin-dir`, `FM_TASK_INBOX` set, manual permission mode):
  - The hook fires in the session and the env reaches it. The marker appeared about 6 s after the prompt showed, and the pane showed `◆ w1 permission`.
  - Approving the prompt removed the marker within one poll (`PostToolUse`), and the pane showed `●` again.
  - A prompt of a backgrounded subagent and of a foreground subagent both wrote `agent=` empty (the Notification carries no `agent_id` here), and the approval removed the marker in both cases.
  - **Known limit**: when the captain denies the prompt (option No) the turn is interrupted and none of the seven clear events fires (no `PostToolUseFailure`, `PermissionDenied` or `Stop`). The marker stays and the pane keeps `◆ permission` until the next prompt of the captain, when `UserPromptSubmit` removes it. The agent is then waiting for the captain's next instruction, so the diamond is not far from the truth, but its reason is stale. A reader age cap would hide a real prompt that waits for hours, so none is added.

## Risks

- `claude plugin test` cannot spawn a process, so the script test is a shell file, `tests/attention.test.sh`. `npm test` in the plugin directory runs both.
