## Context

- Firstmate exports `FM_TASK_INBOX=<home>/state/<id>.inbox` into every launch: ship, scout and secondmate, fresh or relaunch (`bin/fm-spawn.sh`, "Every launch also exports the absolute path of this task's steering inbox"). Second mates therefore have the same variable. No other variable is needed.
- Firstmate's busy hooks (`claude-hook` adapter) record only `UserPromptSubmit`, `Stop`, `StopFailure` and `SessionEnd`. A permission prompt inside a turn changes nothing in `busy-state`.

## Decisions

1. **Marker path**: `"$FM_TASK_INBOX.attention"`, that is `state/<id>.inbox.attention`. It sits beside the inbox directory, in the home of the agent that owns the inbox, so the reader finds it by the same id as `<id>.meta`.
2. **Marker format**: two `key=value` lines, `at=<epoch seconds>` and `message=<one line, at most 200 characters>`. A marker with no numeric `at` is ignored.
3. **Hook script**: POSIX `sh`, no `jq`. It matches `notification_type` itself, so a wrong matcher cannot write a marker. It writes in place (no temp file), so the only file it ever creates is the marker. A half-written marker has no `at` and is ignored.
4. **Staleness**: the reader ignores a marker whose `at` is older than the last activity of the agent, the newest of the busy-state `ts` and the last status line `at`. A clear hook that failed cannot leave a permanent `◆`, because the next prompt or status line is newer.
5. **Row**: the agent gets `reason: 'permission'`, the age of the marker, and the text `permission: <message>`. An open `needs-decision` keeps the reason `decision` and its own text.
6. **Order of the mark** is unchanged: stopped, waiting, working, idle.

## Delivery findings (Claude Code docs, fetched 2026-10-18)

- Plugin command hooks live in `hooks/hooks.json` under a top-level `hooks` key. The same file may hold `modules` (mods reference, Files table). `claude plugin validate` accepts both in one file.
- `Notification` supports the matcher `permission_prompt`. Its stdin carries `notification_type`, `message`, `session_id`. Exit codes of Notification hooks are ignored.
- A hook process inherits the parent environment, so `FM_TASK_INBOX` exported by the launch reaches the hook.
- A plugin enabled in `~/.claude/settings.json` runs its hooks in every session. A project can override the user value (user `false`, project local `true`).
- Enabling at user level is safe for the pane: the mod stays gated by `FM_QUARTERDECK=1` and the firstmate-home rule, and the hook script does nothing without `FM_TASK_INBOX`.
- Open: probe in the live run that the hook fires in a worker session and that the env reaches it.

## Risks

- `claude plugin test` cannot spawn a process, so the script test is a shell file, `tests/attention.test.sh`, run by hand.
