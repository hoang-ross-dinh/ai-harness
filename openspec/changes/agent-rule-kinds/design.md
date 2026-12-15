## Decisions

### The agent reaches the script through the plugin root variable
**Decision:** the agent body writes `${CLAUDE_PLUGIN_ROOT}/scripts/load-agent-rules.sh`.
**Why:** the Claude Code plugin docs say the variable is substituted in agent Markdown content when it loads, and is not set in the Bash tool environment. A `bin/` folder would also work, but claude.ai and Cowork do not install a plugin that has one. Searching the plugin cache is undocumented, and its version folder changes on update.

### Kinds are folders
**Decision:** the script lists `_common/kinds/` to find the known kinds.
**Why:** a new kind then needs a folder and no code change.

### Validate before printing
**Decision:** the script checks every kind before it prints a file.
**Why:** a bad kind must not leave a half-printed rule set that an agent could read as complete.

### Plain `sh`
**Decision:** the script is POSIX `sh`, as the other scripts of the plugin.
**Why:** no new dependency and one style.
