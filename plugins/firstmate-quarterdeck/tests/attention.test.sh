#!/bin/sh
# Test of scripts/attention.sh on a throwaway directory with synthetic hook input.
# `claude plugin test` runs only *.test.ts files in a sandbox with no process spawn, so run this one by hand: sh tests/attention.test.sh
here=$(cd "$(dirname "$0")" && pwd)
script="$here/../scripts/attention.sh"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
fails=0 n=0
ok() { n=$((n + 1)); if [ "$2" = "$3" ]; then echo "(pass) $1"; else echo "(fail) $1: got '$2', want '$3'"; fails=$((fails + 1)); fi; }
prompt='{"session_id":"s1","hook_event_name":"Notification","notification_type":"permission_prompt","message":"Claude needs your permission to use Bash"}'
inbox="$dir/w1.inbox" marker="$dir/w1.inbox.attention"

out=$(printf '%s' "$prompt" | FM_TASK_INBOX="$inbox" sh "$script" set 2>&1); ok "set exits 0 and prints nothing" "$?:$out" "0:"
ok "set writes the message" "$(sed -n 's/^message=//p' "$marker")" "Claude needs your permission to use Bash"
ok "set writes a numeric time" "$(sed -n 's/^at=//p' "$marker" | grep -c '^[0-9][0-9]*$')" "1"
ok "set writes only the marker" "$(ls "$dir")" "w1.inbox.attention"
out=$(FM_TASK_INBOX="$inbox" sh "$script" clear 2>&1); ok "clear exits 0 and prints nothing" "$?:$out" "0:"
ok "clear removes the marker" "$(ls "$dir")" ""
FM_TASK_INBOX="$inbox" sh "$script" clear; ok "clear of a missing marker exits 0" "$?" "0"
printf '%s' "$prompt" | env -u FM_TASK_INBOX sh "$script" set; ok "set without FM_TASK_INBOX exits 0" "$?" "0"
env -u FM_TASK_INBOX sh "$script" clear; ok "clear without FM_TASK_INBOX exits 0" "$?" "0"
ok "nothing is written without FM_TASK_INBOX" "$(ls "$dir")" ""
printf '%s' "$prompt" | sed 's/permission_prompt/idle_prompt/' | FM_TASK_INBOX="$inbox" sh "$script" set
ok "another notification type writes nothing" "$(ls "$dir")" ""
printf '%s' "$prompt" | FM_TASK_INBOX="$dir/gone/w1.inbox" sh "$script" set; ok "a missing directory exits 0" "$?" "0"
printf 'not json' | FM_TASK_INBOX="$inbox" sh "$script" set; ok "bad input exits 0 and writes nothing" "$?:$(ls "$dir")" "0:"
echo "$n checks, $fails failed"
[ "$fails" = 0 ]
