#!/bin/sh
# Static check of the agent files against the crew-agents spec (AC1-AC9, AC9a-AC9f).
here=$(cd "$(dirname "$0")" && pwd)
agents="$here/../agents"
fails=0
ok() { if [ "$2" = "$3" ]; then echo "(pass) $1"; else echo "(fail) $1: got '$2', want '$3'"; fails=$((fails + 1)); fi; }
has() { grep -qiE "$2" "$agents/$1.md" && echo y || echo n; } # has <agent> <regex>

for a in fm-coder fm-reviewer; do
  ok "$a file exists" "$([ -f "$agents/$a.md" ] && echo y)" "y"
  ok "$a sets model inherit" "$(has $a '^model: inherit$')" "y"
  ok "$a reads _common before its own directory" "$(grep -n 'agents/_common/\|agents/'$a'/' "$agents/$a.md" | head -2 | sed 's/.*agents\/\([^/]*\)\/.*/\1/' | tr '\n' ' ')" "_common $a "
  ok "$a names its own directory" "$(has $a "agents/$a/")" "y"
  ok "$a tells to report a TODO gap" "$(has $a 'contains `TODO`')" "y"
  ok "$a states an extension file may replace the loop" "$(has $a 'extension file may replace')" "y"
  ok "$a states the precedence in order" "$(awk '/^## Precedence/{p=1} /^## Principles/{p=0} p&&/^[1-5]\. /{printf "%s", substr($0,4,12)} END{print ""}' "$agents/$a.md")" "The task insThe project The files inThe files inThis file."
  ok "$a reports conflicts with both sources" "$(has $a 'Name both sources and the side you followed')" "y"
  ok "$a names no skill" "$(grep -cE '(^|[^a-z])/[a-z]+-?[a-z]*|Skill tool' "$agents/$a.md")" "0"
  ok "$a holds no internal data" "$(grep -ciE 'gitlab|jira|[A-Z]{2,}-[0-9]+|@[a-z]+\.|https?://' "$agents/$a.md")" "0"
done
ok "fm-reviewer does not restrict tools" "$(grep -c '^tools:' "$agents/fm-reviewer.md")" "0"
ok "fm-reviewer never edits, commits or stages" "$(has fm-reviewer 'Never edit, commit or stage the code under review')" "y"
ok "fm-reviewer flags WHAT and missing WHY comments" "$(has fm-reviewer 'Flag a WHAT comment.*Flag a missing WHY comment')" "y"
ok "fm-reviewer loop has 5 steps" "$(awk '/^## Default loop/{p=1} p&&/^[0-9]\. /{n++} END{print n}' "$agents/fm-reviewer.md")" "5"
ok "fm-reviewer verdict and ranking" "$(has fm-reviewer 'APPROVE or CHANGES.*ranked by impact.*file:line')" "y"
ok "fm-coder prefers WHY comments" "$(has fm-coder 'Prefer WHY comments over WHAT')" "y"
ok "fm-coder loop has 6 steps" "$(awk '/^## Default loop/{p=1} p&&/^[0-9]\. /{n++} END{print n}' "$agents/fm-coder.md")" "6"
ok "fm-coder loop order" "$(awk '/^## Default loop/{p=1} p&&/^[0-9]\. /{sub(/:.*/,""); printf "%s ", substr($0,4)}' "$agents/fm-coder.md")" "Understand Trace Test Change Verify Report "

[ "$fails" -eq 0 ]
