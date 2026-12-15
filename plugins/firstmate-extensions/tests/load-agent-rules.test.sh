#!/bin/sh
# Test of scripts/load-agent-rules.sh with a temporary rules folder and synthetic files only.
here=$(cd "$(dirname "$0")" && pwd)
script="$here/../scripts/load-agent-rules.sh"
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
export FM_AGENTS_ROOT="$root"
fails=0
ok() { if [ "$2" = "$3" ]; then echo "(pass) $1"; else echo "(fail) $1: got '$2', want '$3'"; fails=$((fails + 1)); fi; }
# heads <output>: the heading lines with the root removed, joined by spaces.
heads() { printf '%s\n' "$1" | sed -n "s|^=== $root/||p" | tr '\n' ' '; }

mkdir -p "$root/_common/kinds/backend" "$root/_common/kinds/frontend" "$root/agent-a"
echo "common b" > "$root/_common/b.md"
echo "common a" > "$root/_common/a.md"
echo "not a rule" > "$root/_common/notes.txt"
echo "backend rule" > "$root/_common/kinds/backend/be.md"
echo "frontend rule" > "$root/_common/kinds/frontend/fe.md"
echo "agent rule" > "$root/agent-a/own.md"

out=$(sh "$script" agent-a backend); ok "one kind exits 0" "$?" "0"
ok "order: common, kind, agent; each in name order" "$(heads "$out")" "_common/a.md _common/b.md _common/kinds/backend/be.md agent-a/own.md "
ok "heading holds the path and the file text follows" "$(printf '%s\n' "$out" | grep -A1 "^=== $root/_common/a.md$" | tail -1)" "common a"
ok "non-md file is skipped" "$(printf '%s\n' "$out" | grep -c 'not a rule')" "0"

out=$(sh "$script" agent-a frontend backend)
ok "two kinds follow the order given" "$(heads "$out")" "_common/a.md _common/b.md _common/kinds/frontend/fe.md _common/kinds/backend/be.md agent-a/own.md "

out=$(sh "$script" agent-a); ok "no kind exits 0" "$?" "0"
ok "no kind prints common and agent only" "$(heads "$out")" "_common/a.md _common/b.md agent-a/own.md "

out=$(sh "$script" agent-a mobile 2>&1); code=$?
ok "unknown kind exits non-zero" "$code" "1"
ok "unknown kind prints the known list" "$out" "unknown kind: mobile (known: backend, frontend)"
out=$(sh "$script" agent-a backend mobile 2>&1)
ok "unknown kind after a good kind prints no rules" "$out" "unknown kind: mobile (known: backend, frontend)"
out=$(sh "$script" agent-a ../kinds 2>&1); ok "kind with a path part exits non-zero" "$?" "1"
ok "kind with a path part prints the error" "$(printf '%s\n' "$out" | grep -c '^unknown kind: ../kinds')" "1"

out=$(sh "$script" agent-missing backend); ok "missing agent folder exits 0" "$?" "0"
ok "missing agent folder prints common and kind only" "$(heads "$out")" "_common/a.md _common/b.md _common/kinds/backend/be.md "

# A new kind is a new folder: the script does not change.
mkdir "$root/_common/kinds/data"; echo "data rule" > "$root/_common/kinds/data/d.md"
out=$(sh "$script" agent-a data); ok "new kind folder exits 0" "$?" "0"
ok "new kind folder is found with no script change" "$(heads "$out")" "_common/a.md _common/b.md _common/kinds/data/d.md agent-a/own.md "
out=$(sh "$script" agent-a mobile 2>&1)
ok "new kind appears in the known list" "$out" "unknown kind: mobile (known: backend, data, frontend)"

# Missing _common folder is not an error.
rm -rf "$root/_common"
out=$(sh "$script" agent-a); ok "missing _common exits 0" "$?" "0"
ok "missing _common prints the agent files only" "$(heads "$out")" "agent-a/own.md "

[ "$fails" -eq 0 ]
