#!/bin/sh
# Test of scripts/attention.sh on a throwaway directory with synthetic hook input.
# `claude plugin test` runs only *.test.ts files in a sandbox with no process spawn, so this file has its own entry:
# `npm test` in the plugin directory runs both (or run `sh tests/attention.test.sh` alone).
here=$(cd "$(dirname "$0")" && pwd)
script="$here/../scripts/attention.sh"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
mkdir "$dir/cwd" "$dir/ro"
cd "$dir/cwd" || exit 1
fails=0 n=0
ok() { n=$((n + 1)); if [ "$2" = "$3" ]; then echo "(pass) $1"; else echo "(fail) $1: got '$2', want '$3'"; fails=$((fails + 1)); fi; }
note() { printf '{"session_id":"%s","hook_event_name":"Notification","notification_type":"%s","message":"%s"}\n' "$1" "$2" "$3"; }
inbox="$dir/w1.inbox" marker="$dir/w1.inbox.attention"
set_() { FM_TASK_INBOX="$inbox" sh "$script" set 2>&1; } # reads the hook input on stdin
clear_() { FM_TASK_INBOX="$inbox" sh "$script" clear 2>&1; } # reads the hook input on stdin
files() { ls "$dir" | grep -v '^cwd$' | grep -v '^ro$'; }
val() { sed -n "s/^$1=//p" "$marker"; }

out=$(note s1 permission_prompt "Claude needs your permission to use Bash" | set_); ok "set exits 0 and prints nothing" "$?:$out" "0:"
ok "set writes the message" "$(val message)" "Claude needs your permission to use Bash"
ok "set writes a numeric time" "$(val at | grep -c '^[0-9][0-9]*$')" "1"
ok "set writes the session" "$(val session)" "s1"
ok "set leaves only the marker, no temp file" "$(files)" "w1.inbox.attention"

# F1: a clear of another session, or of a subagent, keeps the marker; the same session removes it
printf '{"session_id":"s2"}\n' | clear_; ok "clear of another session keeps the marker" "$(files)" "w1.inbox.attention"
printf '{"session_id":"s1","agent_id":"a1"}\n' | clear_; ok "clear of a subagent keeps the marker" "$(files)" "w1.inbox.attention"
printf '' | clear_; ok "clear with no input keeps the marker" "$(files)" "w1.inbox.attention"
out=$(printf '{"session_id":"s1"}\n' | clear_); ok "clear of the same session exits 0 and prints nothing" "$?:$out" "0:"
ok "clear of the same session removes the marker" "$(files)" ""
printf '{"session_id":"s1"}' | clear_; ok "clear of a missing marker exits 0 and writes nothing" "$?:$(files)" "0:"
note s1 permission_prompt x | set_ >/dev/null
printf '{"session_id":"s1"}' | clear_; ok "clear reads input with no newline" "$(files)" ""

# a subagent prompt: written with the agent, cleared by the same agent only
printf '{"session_id":"s1","agent_id":"a1","notification_type":"permission_prompt","message":"sub"}\n' | set_ >/dev/null; ok "set writes the agent" "$(val agent)" "a1"
printf '{"session_id":"s1"}\n' | clear_; ok "a clear of the parent leaves a subagent marker" "$(files)" "w1.inbox.attention"
printf '{"session_id":"s1","agent_id":"a2"}\n' | clear_; ok "a clear of another subagent leaves it" "$(files)" "w1.inbox.attention"
printf '{"session_id":"s1","agent_id":"a1"}\n' | clear_; ok "a clear of the same subagent removes it" "$(files)" ""
note s1 permission_prompt x | set_ >/dev/null; ok "a prompt of the main agent has an empty agent" "$(val agent)" ""
printf '{"session_id":"s1"}\n' | clear_

# not a firstmate launch, or an unusable path: nothing is written, not even in the current directory
note s1 permission_prompt x | env -u FM_TASK_INBOX sh "$script" set; ok "set without FM_TASK_INBOX exits 0" "$?" "0"
printf '{"session_id":"s1"}' | env -u FM_TASK_INBOX sh "$script" clear; ok "clear without FM_TASK_INBOX exits 0" "$?" "0"
ok "nothing is written without FM_TASK_INBOX" "$(files)$(ls "$dir/cwd")" ""
note s1 permission_prompt x | FM_TASK_INBOX="" sh "$script" set; ok "an empty FM_TASK_INBOX writes nothing" "$(files)$(ls "$dir/cwd")" ""
note s1 permission_prompt x | FM_TASK_INBOX="rel.inbox" sh "$script" set; ok "a relative FM_TASK_INBOX writes nothing in the current directory" "$(files)$(ls "$dir/cwd")" ""
note s1 permission_prompt x | FM_TASK_INBOX="./rel.inbox" sh "$script" set; ok "a ./ FM_TASK_INBOX writes nothing in the current directory" "$(files)$(ls "$dir/cwd")" ""
note s1 permission_prompt x | FM_TASK_INBOX="$dir/gone/w1.inbox" sh "$script" set; ok "a missing directory exits 0 and writes nothing" "$?:$(files)$(ls "$dir/gone" 2>&1 | grep -vc 'No such')" "0:0"
note s1 idle_prompt "permission_prompt" | set_; ok "another notification type writes nothing" "$(files)" ""
printf 'not json\n' | set_; ok "bad input writes nothing" "$(files)" ""
printf '' | set_; ok "empty input writes nothing" "$(files)" ""

# a notification of another type leaves an existing marker alone
note s1 permission_prompt first | set_ >/dev/null
note s1 idle_prompt other | set_ >/dev/null; ok "another notification type keeps the marker" "$(val message)" "first"
note s9 permission_prompt second | set_ >/dev/null; ok "a new prompt replaces the marker" "$(val message):$(val session)" "second:s9"
printf '{"session_id":"s9"}\n' | clear_

# message handling
printf '{"session_id":"s1","notification_type":"permission_prompt","message":"Allow \\"ls\\" now"}\n' | set_ >/dev/null; ok "an escaped quote stays in the message" "$(val message)" 'Allow "ls" now'
printf '{"session_id":"s1","notification_type":"permission_prompt","message":"a\\nb"}\n' | set_ >/dev/null; ok "an escaped newline makes one line" "$(val message)" "a b"
printf '{"session_id":"s1","notification_type":"permission_prompt","message":"C:\\\\new"}\n' | set_ >/dev/null; ok "a doubled backslash before a letter stays a backslash" "$(val message)" 'C:\new'
printf '{"message":"first","session_id":"s1","notification_type":"permission_prompt"}\n' | set_ >/dev/null; ok "the key order does not matter" "$(val message)" "first"
long=$(printf 'x%.0s' $(seq 1 500)); note s1 permission_prompt "$long" | set_ >/dev/null; ok "the message is cut at 200 characters" "$(val message | tr -d '\n' | wc -c | tr -d ' ')" "200"
note s1 permission_prompt "" | set_ >/dev/null; ok "an empty message gets a default text" "$(val message)" "permission needed"
note s1 permission_prompt '%s %n $HOME `x`' | set_ >/dev/null; ok "shell syntax in the message is stored as text" "$(val message)" '%s %n $HOME `x`'
printf '{"session_id":"s1"}\n' | clear_

# F5: an unwritable directory gives no output and exit 0
chmod 555 "$dir/ro"
out=$(note s1 permission_prompt x | FM_TASK_INBOX="$dir/ro/w1.inbox" sh "$script" set 2>&1); ok "an unwritable directory exits 0 with no output" "$?:$out" "0:"
chmod 755 "$dir/ro"

# hooks.json: one line per event; every end of a wait clears, and only the permission_prompt notification sets
hooks="$here/../hooks/hooks.json"
for e in PostToolUse PostToolUseFailure PermissionDenied UserPromptSubmit Stop StopFailure SessionEnd; do
  ok "hooks.json runs clear on $e" "$(grep "^    \"$e\": " "$hooks" | grep -c 'attention.sh.. clear')" "1"
done
ok "hooks.json runs set on the permission_prompt notification only" "$(grep '^    "Notification": ' "$hooks" | grep '"matcher": "permission_prompt"' | grep -c 'attention.sh.. set')" "1"
ok "hooks.json runs set once, and no other event" "$(grep -c 'attention.sh.. set' "$hooks"):$(grep -c '^    "' "$hooks")" "1:8"
ok "hooks.json keeps the modules entry" "$(grep -c '"modules": \["./register.ts"\]' "$hooks")" "1"

echo "$n checks, $fails failed"
[ "$fails" = 0 ]
