# Changelog

All notable changes to the teams plugin are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.3.0] - 2026-07-18

### Added
- TODO tracking subcommands (`todos add`, `todos done`, `todos list`) on the ticket system
- TODO Protocol documentation covering lifecycle, conventions, and agent usage
- Behavioral evals #16–18 covering TODO workflows
- Unit and integration tests for TODO tracking
- `run-eval.sh` runner harness for executing evals in single or batch mode
- Evals README documenting eval structure and how to run them
- Three synthetic JSONL conversation fixtures for eval testing
- `KNOWN_TOOLS` constant to guard against unknown tool names in eval assertions

### Changed
- Repurposed the ticket `notes` field to store TODO items
- Moved QA test plan into a structured ticket comment

### Fixed
- `verify-assertions.ts` ordering regex failing on assertions with filler words
- `check-ticket-state.ts` `extractPhase` not capturing multi-word statuses
- `extract-tool-calls.ts` crashing on missing file reads
- Agent definition template variables causing rendering errors

## [0.2.0] - 2026-07-10

### Added
- `team-journal.ts` script for formatting team journal entries from ticket comments
- Journal formatting tests
- Five new evals and expanded coverage for eval #3 (all 6 pipeline roles)
- `$TICKET_CLI` variable wired into all six agent definitions
- `qc_spawned` assertion to verify QC agent launch in fast pipeline

### Changed
- Split `scripts-reference.md` into focused reference files (`scripts/CLAUDE.md`, `ticket-system/cli-reference.md`)
- Moved conventions and templates into dedicated subdirectories
- Updated cross-references across agent and skill files

### Removed
- `BeansProvider` class, configuration, and usage guide
- Beans provider as config fallback (replaced by backlog provider)

### Fixed
- `$TICKET_CLI` not resolving correctly inside agent prompts
- `{baseDir}` placeholder left unsubstituted in agent variable blocks
- `skill_name` mismatch between agent definition and registered skill name
- Incorrect agent file path reference in SKILL.md
- Missing `{baseDir}/` prefix on convention file references

## [0.1.0] - 2026-07-10

### Added
- Initial teams plugin with marketplace structure and plugin metadata
- `orchestrate` skill driving a full ticket implementation pipeline
- Six agent definitions: tech-lead, coder, reviewer, qa, qc, shipper
- Two pipeline modes: full (TL → CD+QA → R → QC → SP) and fast (CD → R → QC)
- Evaluation suite with initial eval cases and integration tests
- Precheck auto-configuration of backlog statuses before ticket execution
- `CLAUDE.md` and `README` for the plugin

### Changed
- Expanded phase-to-status mapping from 3 statuses to 6 custom ticket statuses
- Consolidated backlog agent documentation into the main guide

### Removed
- `show --json` flag from the ticket display command
