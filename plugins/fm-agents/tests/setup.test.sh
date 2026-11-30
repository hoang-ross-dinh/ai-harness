#!/bin/sh
# Test of scripts/setup-agents.sh with a temporary HOME: creates, never overwrites, idempotent.
here=$(cd "$(dirname "$0")" && pwd)
script="$here/../scripts/setup-agents.sh"
home=$(mktemp -d)
trap 'rm -rf "$home"' EXIT
root="$home/.config/harness/agents"
fails=0
ok() { if [ "$2" = "$3" ]; then echo "(pass) $1"; else echo "(fail) $1: got '$2', want '$3'"; fails=$((fails + 1)); fi; }

out=$(HOME="$home" sh "$script"); ok "first run exits 0" "$?" "0"
ok "first run prints one created line per file" "$(printf '%s\n' "$out" | grep -c '^created ')" "4"
ok "first run prints no kept line" "$(printf '%s\n' "$out" | grep -c '^kept ')" "0"
ok "creates the three directories" "$(ls "$root" | tr '\n' ' ')" "_common fm-coder fm-reviewer "
ok "every directory holds a template" "$(for d in _common fm-coder fm-reviewer; do ls "$root/$d"/*.md >/dev/null 2>&1 && echo y; done | wc -l | tr -d ' ')" "3"
ok "every template has a heading and a TODO" "$(for f in "$root"/*/*.md; do head -1 "$f" | grep -q '^# ' && grep -q TODO "$f" && echo y; done | wc -l | tr -d ' ')" "4"

# A filled file and a dangling symlink must stay as they are.
echo "filled by hand" > "$root/_common/mr.md"
rm "$root/fm-coder/workflow.md"; ln -s "$home/missing" "$root/fm-coder/workflow.md"
out=$(HOME="$home" sh "$script"); ok "re-run exits 0" "$?" "0"
ok "re-run keeps the filled file unchanged" "$(cat "$root/_common/mr.md")" "filled by hand"
ok "re-run keeps a dangling symlink and writes nothing through it" "$(ls "$home/missing" 2>&1 | grep -c 'No such file')" "1"
ok "re-run prints kept for every file" "$(printf '%s\n' "$out" | grep -c '^kept ')" "4"
ok "re-run prints no created line" "$(printf '%s\n' "$out" | grep -c '^created ')" "0"

# A removed file comes back, the others stay.
rm "$root/_common/git.md"
out=$(HOME="$home" sh "$script")
ok "a removed template is created again" "$(printf '%s\n' "$out" | grep -c '^created .*_common/git.md$')" "1"

# No internal data in the templates.
ok "templates hold no internal data" "$(cat "$root"/_common/git.md "$root"/fm-reviewer/workflow.md | grep -ciE 'gitlab|jira|@|https?://')" "0"

[ "$fails" -eq 0 ]
