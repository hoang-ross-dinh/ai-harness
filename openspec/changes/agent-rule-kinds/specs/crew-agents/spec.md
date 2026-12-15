## ADDED Requirements

### Requirement: Rule files load by kind of work
The script `load-agent-rules.sh <agent> <kind>...` SHALL print every `*.md` file of `_common/`, then every `*.md` file of `_common/kinds/<kind>/` for each kind in the order given, then every `*.md` file of `<agent>/`. Each folder SHALL print its files in name order. Each file SHALL follow a heading line that holds its path. The base folder SHALL default to `~/.config/harness/agents` and SHALL be overridable by the `FM_AGENTS_ROOT` variable. A missing `_common` or agent folder SHALL print nothing and SHALL NOT be an error.

#### Scenario: One kind
- **WHEN** the script runs with the agent `agent-a` and the kind `backend`
- **THEN** it prints the `_common` files, then the `backend` kind files, then the `agent-a` files, each after its path heading

#### Scenario: Two kinds
- **WHEN** the script runs with the kinds `frontend` and `backend`, in that order
- **THEN** the `frontend` files print before the `backend` files

#### Scenario: Missing agent folder
- **WHEN** the agent folder does not exist
- **THEN** the script exits 0 and prints the `_common` and kind files only

### Requirement: Unknown kind is an error
IF a kind has no folder under `_common/kinds/`, THEN the script SHALL exit non-zero and print `unknown kind: <k> (known: <list>)`, where the list holds the names of the folders under `_common/kinds/` in name order. The script SHALL check every kind before it prints any file.

#### Scenario: Unknown kind
- **WHEN** the script runs with the kind `mobile` and the folders `backend` and `frontend` exist
- **THEN** it exits 1 and prints `unknown kind: mobile (known: backend, frontend)` and no rule file

### Requirement: A new kind is a folder
A new kind SHALL be added by adding a folder under `_common/kinds/`. The script SHALL NOT change for it.

#### Scenario: New kind folder
- **WHEN** the folder `_common/kinds/data` is added
- **THEN** the script accepts the kind `data` and lists `data` among the known kinds

### Requirement: Agents decide the kind up front
An `fm-*` agent body SHALL tell the agent to decide the kind or kinds of work from the task text and from the files the change touches, before any other work. It SHALL tell the agent to run the script with the agent name and the kinds, and to name the kinds and the rule files read in its report. It SHALL keep the rule that a missing folder or a file with `TODO` is named in the report as a gap.

#### Scenario: Change across layers
- **WHEN** a task touches backend and frontend files
- **THEN** the agent runs the script with both kinds before other work and names both kinds and the rule files in its report

## MODIFIED Requirements

### Requirement: Precedence of sources
WHEN two sources disagree, an `fm-*` agent SHALL follow the more specific one. From most to least specific the order SHALL be: the task instructions, the project `CLAUDE.md` or `AGENTS.md`, the files of the agent folder, the files of the kind folders, the files of `_common`, the agent file. The agent SHALL list each resolved conflict in its report and name both sources and the side followed.

#### Scenario: Kind folder against common
- **WHEN** a kind folder rule and a `_common` rule disagree
- **THEN** the agent follows the kind folder rule and lists the conflict in its report
