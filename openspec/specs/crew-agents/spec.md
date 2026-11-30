# crew-agents Specification

## Purpose
TBD - created by archiving change add-fm-agents-plugin. Update Purpose after archive.
## Requirements
### Requirement: Agents and model
The plugin `firstmate-extensions` SHALL contain the agent files `fm-coder.md` and `fm-reviewer.md`. Both files SHALL set `model: inherit`. `fm-reviewer.md` SHALL NOT restrict its tool list.

#### Scenario: Rule model wins
- **WHEN** a worker runs `fm-coder` under a rule that sets `"model": "sonnet"`
- **THEN** the agent file does not pin a model and the worker runs on Sonnet

### Requirement: Layered conventions
An `fm-*` agent SHALL read every `*.md` in `~/.config/harness/agents/_common/`, then every `*.md` in `~/.config/harness/agents/<own name>/`, before other work.

#### Scenario: Coder reads both layers
- **WHEN** `_common/mr.md` and `fm-coder/spec.md` exist and an `fm-coder` session starts
- **THEN** the agent reads `_common/mr.md` before `fm-coder/spec.md`

### Requirement: General core, extendable
An `fm-*` agent body SHALL hold only its role, principles, loading rule and a default loop that names no skill. The body SHALL state that an extension file may replace the default loop. The `fm-coder` loop SHALL have 6 steps: understand, trace, test, change, verify, report. The `fm-reviewer` loop SHALL have 5 steps: understand, scope, check, verify, report. The `fm-reviewer` report SHALL carry a verdict of APPROVE or CHANGES and findings ranked by impact, each with file:line. The `fm-coder` body SHALL tell the agent to prefer WHY comments over WHAT comments.

#### Scenario: Extension replaces the loop
- **WHEN** `fm-coder/workflow.md` defines a loop with a `/tdd` step and an `fm-coder` worker starts a task
- **THEN** it follows the loop in `workflow.md`, not the default loop

### Requirement: Most specific source wins, conflicts reported
An `fm-*` agent SHALL resolve a conflict in this order: the task instructions, the project `CLAUDE.md` or `AGENTS.md`, the `<agent>/` files, the `_common/` files, the agent body. WHEN it resolves a conflict, its report SHALL name both sources and the side it followed.

#### Scenario: Branch rule conflict
- **WHEN** `_common/git.md` sets branch `<ticket>-<desc>`, the project `CLAUDE.md` sets `feature/<desc>` and `fm-coder` creates a branch
- **THEN** it uses `feature/<desc>` and its report lists the conflict and the side it followed

### Requirement: Missing conventions do not stop work
IF a conventions directory is missing or empty, or a file contains `TODO`, THEN the agent SHALL state the gap in its report and continue with its generic body.

#### Scenario: Template not filled
- **WHEN** `_common/mr.md` still contains `TODO` and an `fm-coder` worker finishes its task
- **THEN** its report names `_common/mr.md` as incomplete

### Requirement: Reviewer does not change reviewed code
`fm-reviewer` SHALL NOT edit, commit or stage the code under review, and MAY write a review report file. It SHALL flag a WHAT comment and a missing WHY comment as findings.

#### Scenario: Review report
- **WHEN** `fm-reviewer` finishes a review task
- **THEN** it may have written a review report file and the reviewed code has no change from the reviewer

### Requirement: No internal data
The plugin files and the setup script templates SHALL contain no internal host, ticket key, label, customer name, person name, branch or merge request rule, or credential.

#### Scenario: Public content only
- **WHEN** the plugin files are scanned for company names, hosts, ticket keys and URLs
- **THEN** the scan finds none

### Requirement: Scaffold never overwrites
WHEN the setup script runs, it SHALL create `_common/`, `fm-coder/` and `fm-reviewer/` under `~/.config/harness/agents/`, and a template file with headings and `TODO` placeholders in each. IF a target file already exists, THEN the script SHALL keep it unchanged. The script SHALL print one line per file that starts with `created` or `kept`.

#### Scenario: First run
- **WHEN** the script runs with no `~/.config/harness/agents/` directory
- **THEN** the three directories exist, each holds template files and every printed line starts with `created`

#### Scenario: Re-run
- **WHEN** `_common/mr.md` holds filled content and the script runs again
- **THEN** `_common/mr.md` is unchanged and the script prints `kept` for it

### Requirement: Code references name the commit
WHEN an `fm-*` agent cites code in a report, it SHALL write `path:line` relative to the repository root, and `path:<a>-<b>` for several lines. It SHALL write one `Code at <short sha>:` line above the references. The agent bodies SHALL state this rule and SHALL hold no web link or web link format. The `fm-reviewer` body SHALL name the reviewed head as the hash source when it differs from `HEAD`.

#### Scenario: Reviewer cites one line
- **WHEN** the reviewer cites line 136 of `src/app.py` at commit `a1b2c3d4`
- **THEN** the report shows `Code at a1b2c3d4:` and below it `- src/app.py:136`, and no web link

#### Scenario: Several lines
- **WHEN** a worker cites lines 136 to 140 of `src/app.py`
- **THEN** the report shows `src/app.py:136-140`

### Requirement: Work continues after compaction
An `fm-*` agent body SHALL tell the agent to keep going with its work after context compaction and not to stop early.

#### Scenario: Compaction mid-task
- **WHEN** the context of an `fm-coder` worker is compacted before its task is done
- **THEN** the worker continues the task

### Requirement: No memory files
An `fm-*` agent body SHALL tell the agent not to write memory files.

#### Scenario: Learned fact
- **WHEN** an `fm-reviewer` worker learns a fact about the project
- **THEN** it writes no memory file

