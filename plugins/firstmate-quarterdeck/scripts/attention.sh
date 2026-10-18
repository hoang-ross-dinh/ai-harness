#!/bin/sh
# quarterdeck attention marker: the one writer of "$FM_TASK_INBOX.attention".
#   attention.sh set    Notification (permission_prompt): reads the hook JSON on stdin, writes the marker
#   attention.sh clear  PostToolUse, PostToolUseFailure, PermissionDenied, UserPromptSubmit, Stop, StopFailure,
#                       SessionEnd: removes the marker of the same session
# It acts only when FM_TASK_INBOX is an absolute path (every firstmate launch exports one) and the directory of the
# marker exists. It writes (through a temp file beside it) and removes only the marker, prints nothing and always
# exits 0, so it never blocks a prompt or a tool. The usual clear, with no marker, spawns no process.
# The marker is `at=<epoch>`, `session=<session_id>`, `agent=<agent_id>`, `message=<one line>`. A clear removes the marker only when the
# session and the agent (`agent_id`, empty for the main agent) of the hook are those that wrote it.
case "$FM_TASK_INBOX" in /*) ;; *) exit 0 ;; esac
marker="$FM_TASK_INBOX.attention"
[ -d "${marker%/*}" ] || exit 0
IFS= read -r input || : # one line of JSON; the last line may have no newline
field() { printf '%s' "$input" | sed -nE "s/.*\"$1\"[[:space:]]*:[[:space:]]*\"(([^\"\\\\]|\\\\.)*)\".*/\1/p" | head -n 1; }
case "$1" in
  clear)
    [ -e "$marker" ] || exit 0
    sid=$(field session_id)
    [ -n "$sid" ] && [ "$(sed -n 's/^session=//p' "$marker" 2>/dev/null)" = "$sid" ] && [ "$(sed -n 's/^agent=//p' "$marker" 2>/dev/null)" = "$(field agent_id)" ] && rm -f "$marker" 2>/dev/null
    ;;
  set)
    [ "$(field notification_type)" = permission_prompt ] || exit 0
    msg=$(field message | sed -e 's/\\\\/@@BS@@/g' -e 's/\\"/"/g' -e 's/\\[nrt]/ /g' -e 's/@@BS@@/\\/g' | tr -d '\n\r' | cut -c1-200)
    tmp="$marker.$$"
    {
      printf 'at=%s\nsession=%s\nagent=%s\nmessage=%s\n' "$(date +%s)" "$(field session_id)" "$(field agent_id)" "${msg:-permission needed}" > "$tmp" && mv -f "$tmp" "$marker"
    } 2>/dev/null || rm -f "$tmp" 2>/dev/null
    ;;
esac
exit 0
