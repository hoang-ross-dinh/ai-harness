## MODIFIED Requirements

### Requirement: Agents and model
The plugin `firstmate-extensions` SHALL contain the agent files `fm-coder.md` and `fm-reviewer.md`. Both files SHALL set `model: inherit`. `fm-reviewer.md` SHALL NOT restrict its tool list.

#### Scenario: Rule model wins
- **WHEN** a worker runs `fm-coder` under a rule that sets `"model": "sonnet"`
- **THEN** the agent file does not pin a model and the worker runs on Sonnet
