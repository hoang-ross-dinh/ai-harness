## Why

The captain decided to install `fm-coder` and `fm-reviewer` as a Claude Code plugin and to name that plugin `firstmate-extensions`, because it will hold more than agents later. Today no `fm-coder` definition is installed where Claude Code looks, so a worker launched with `fm-coder` runs the default prompt.

## What Changes

1. **Rename.** The directory `plugins/fm-agents` becomes `plugins/firstmate-extensions`. The plugin name in `plugin.json`, `package.json` and the marketplace entry becomes `firstmate-extensions`. The README section and paths follow.
2. **Agent names stay.** The agents keep the names `fm-coder` and `fm-reviewer`.
3. **Version.** The plugin version moves from 0.1.0 to 0.1.1, as the repository bumps the plugin version on a change.
4. **History.** The archived changes keep the name `fm-agents`. They are not edited.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `crew-agents`: the requirement `Agents and model` names the new plugin.

## Impact

- Renamed: `plugins/fm-agents` to `plugins/firstmate-extensions`.
- Changed: `plugin.json`, `package.json`, `.claude-plugin/marketplace.json`, `README.md`, `openspec/specs/crew-agents/spec.md`.
- An installed copy under the old name `fm-agents` is not migrated. The captain installs the new name later.
