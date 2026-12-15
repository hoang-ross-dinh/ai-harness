# ai-skills

Claude Code plugin marketplace repository.

## Structure

- `.claude-plugin/marketplace.json` — plugin registry (lists all plugins, owner, schema)
- `plugins/<name>/` — each plugin directory
  - `.claude-plugin/plugin.json` — plugin metadata (name, version, description)
  - `agents/` — agent definitions (.md files)
  - `skills/<skill-name>/SKILL.md` — skill definition with YAML frontmatter

## Adding a Plugin

1. Create `plugins/<name>/` with `.claude-plugin/plugin.json`
2. Add skill(s) under `plugins/<name>/skills/<skill-name>/SKILL.md`
3. Add agent definitions under `plugins/<name>/agents/` if needed
4. Register in `.claude-plugin/marketplace.json` → `plugins` array

## Golden rules

- Every change ships its OpenSpec spec change in the same PR, under `openspec/changes/<name>/`.

## Rules

- Never commit runtime artifacts (`.beans/`, `.beads/`, `.history/`)
- Keep plugin.json version in sync with marketplace.json when bumping
- Each plugin is self-contained — no cross-plugin imports
