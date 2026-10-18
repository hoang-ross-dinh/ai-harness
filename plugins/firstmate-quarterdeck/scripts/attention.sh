#!/bin/sh
# quarterdeck attention marker: the one writer of "$FM_TASK_INBOX.attention".
#   attention.sh set    Notification (permission_prompt): reads the hook JSON on stdin, writes the marker
#   attention.sh clear  PostToolUse, UserPromptSubmit, Stop: removes the marker
# It acts only when FM_TASK_INBOX is set (every firstmate launch exports it) and the inbox's directory exists.
# It writes and removes that one file, prints nothing and always exits 0, so it never blocks a prompt or a tool.
[ -n "$FM_TASK_INBOX" ] || exit 0
marker="$FM_TASK_INBOX.attention"
[ -d "$(dirname "$marker")" ] || exit 0
case "$1" in
  clear) rm -f "$marker" 2>/dev/null ;;
  set)
    input=$(cat)
    kind=$(printf '%s' "$input" | sed -n 's/.*"notification_type"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
    [ "$kind" = permission_prompt ] || exit 0
    msg=$(printf '%s' "$input" | sed -n 's/.*"message"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 | tr -d '\n\r' | cut -c1-200)
    printf 'at=%s\nmessage=%s\n' "$(date +%s)" "${msg:-permission needed}" > "$marker" 2>/dev/null
    ;;
esac
exit 0
