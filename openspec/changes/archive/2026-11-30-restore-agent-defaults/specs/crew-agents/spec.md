## ADDED Requirements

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
