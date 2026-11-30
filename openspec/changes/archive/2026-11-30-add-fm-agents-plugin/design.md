## Context

The plugin is public, so the agent files carry only generic content. The captain's conventions (branch, merge request and ticket rules, skill setup) stay in `~/.config/harness/agents/` and are read at run time.

## Decisions

1. **A new plugin, not a change to `teams`.** The `teams` agents (`orchestrate-coder`, `orchestrate-reviewer`) expect an orchestrator that wakes them with SendMessage and pin a model. The repo rule says each plugin is self-contained, so `fm-agents` is a separate plugin.
2. **`model: inherit` in both files.** The dispatch rule's model must win over the agent file.
3. **No `tools:` key on `fm-reviewer`.** A reviewer sometimes writes a review report file. The never-edit rule is an instruction in the body (D7). A post-review branch check was struck.
4. **The body names no skill.** A skill name would tie the generic core to one setup. An extension file adds the skill steps, and may replace the whole default loop.
5. **Plain-file layering, no index.** The agent reads `_common/*.md`, then `<agent>/*.md`, in name order. A private project rule goes under a project heading in one of those files (D16).
6. **Templates inside the script.** The script writes four small templates with `printf`. One file holds the whole scaffold, so no template directory can drift from the script. Each template has a heading, a Rules and an Examples section, and `TODO` placeholders, so the agent reports the gap until a person fills it.
7. **Never overwrite, also for a dangling symlink.** The script tests `-e` and `-L`, so it does not write through a symlink that points nowhere.
8. **Tests are shell scripts.** `tests/setup.test.sh` runs the script under a temporary `HOME`. `tests/agents.test.sh` checks the agent files against the requirements. `claude plugin validate` checks the manifest. `npm test` in the plugin directory runs all three.

## Risks

- With warn-and-continue (D12), a worker on a machine with no filled conventions runs with no branch, merge request or ticket rules. The report names the gap.
- The agent body may replace the default Claude Code system prompt. The scratch test launch (a separate task) records this.
- The agent files are instructions, not code. The static test proves their text and cannot prove that a model obeys it.
