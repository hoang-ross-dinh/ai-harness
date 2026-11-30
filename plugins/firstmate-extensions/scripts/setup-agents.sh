#!/bin/sh
# Scaffold ~/.config/harness/agents/ for the fm-coder and fm-reviewer agents.
# Creates a missing directory or template file and never touches an existing file.
# Each template holds headings and TODO placeholders only: fill them in by hand.
root="${HOME:?HOME is not set}/.config/harness/agents"

# put <relative-path> <title>: write the template on stdin unless the file exists.
put() {
  f="$root/$1"
  mkdir -p "$(dirname "$f")" || exit 1
  # -L too: a dangling symlink must count as existing, not be written through.
  if [ -e "$f" ] || [ -L "$f" ]; then echo "kept $f"; return; fi
  printf '# %s\n\n## Rules\n\nTODO: write the rules for this topic.\n\n## Examples\n\nTODO: add one example.\n' "$2" > "$f" || exit 1
  echo "created $f"
}

put _common/git.md "Git conventions"
put _common/mr.md "Merge request conventions"
put fm-coder/workflow.md "Coder workflow"
put fm-reviewer/workflow.md "Reviewer workflow"
