#!/bin/sh
# Print the rule files an agent must follow: load-agent-rules.sh <agent> <kind>...
# Order: _common/*.md, then _common/kinds/<kind>/*.md per kind in the order given, then <agent>/*.md.
# Each file follows a "=== <path>" heading line. A missing _common or agent folder prints nothing.
# A kind is a folder under _common/kinds/, so a new kind needs no change here.
root="${FM_AGENTS_ROOT:-${HOME:?HOME is not set}/.config/harness/agents}"

[ $# -ge 1 ] || { echo "usage: load-agent-rules.sh <agent> <kind>..." >&2; exit 2; }
agent=$1
shift

# Check every kind before printing, so a bad kind never leaves a half-printed rule set.
for k in "$@"; do
  # Reject a kind that could leave the kinds folder (../x, a/b), not only a missing one.
  case $k in */* | . | .. | '') bad=1 ;; *) bad=; [ -d "$root/_common/kinds/$k" ] || bad=1 ;; esac
  if [ -n "$bad" ]; then
    known=$(ls "$root/_common/kinds" 2>/dev/null | tr '\n' ' ' | sed 's/ $//; s/ /, /g')
    echo "unknown kind: $k (known: $known)" >&2
    exit 1
  fi
done

# dump <dir>: print each *.md of the folder in name order. A glob with no match stays literal, so test -f.
dump() {
  for f in "$1"/*.md; do
    [ -f "$f" ] || continue
    echo "=== $f"
    cat "$f"
    echo
  done
}

dump "$root/_common"
for k in "$@"; do dump "$root/_common/kinds/$k"; done
dump "$root/$agent"
