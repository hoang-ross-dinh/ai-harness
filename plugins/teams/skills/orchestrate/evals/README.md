# Orchestrate Skill Evals

Behavioral evaluation suite for the orchestrate skill's orchestrator — verifies that the orchestrator follows its pipeline rules, delegation patterns, and discipline constraints.

## Running Evals

### Prerequisites

- Node 22+ (for `--experimental-strip-types`)
- A transcript JSONL file from a Claude Code session where the orchestrate skill was invoked

### Single eval

```bash
./scripts/run-eval.sh <eval-id> <transcript.jsonl>
```

### All evals

```bash
./scripts/run-eval.sh all <transcript.jsonl>
```

## Pipeline

```
Transcript (JSONL) → extract-tool-calls.ts → verify-assertions.ts → Grading JSON
                                                                    ↘ run-eval.sh (summary)
```

1. **extract-tool-calls.ts** — Parses Claude Code agent transcripts, extracts tool calls and text output blocks with monotonic indices
2. **verify-assertions.ts** — Checks eval assertions against extracted data, outputs grading JSON
3. **check-ticket-state.ts** — Optional post-eval verifier for ticket system state (runs against live provider)
4. **run-eval.sh** — Orchestrates the pipeline, prints colored pass/fail summary

## Transcript Format

The transcript is a JSONL file — one JSON object per line. Two formats are supported:

**Pre-normalized** (tool call per line):
```json
{"tool": "Agent", "params": {"subagent_type": "orchestrate-coder", "prompt": "..."}}
```

**Claude Code raw transcript** (assistant messages with content blocks):
```json
{"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Agent", "input": {...}}, {"type": "text", "text": "..."}]}}
```

## Authoring Evals

Each eval in `evals.json` has:

| Field | Description |
|-------|-------------|
| `id` | Unique numeric ID |
| `name` | Kebab-case identifier |
| `prompt` | The scenario prompt given to the orchestrator |
| `expected_output` | Human-readable description of expected behavior |
| `files` | Files to pre-populate (usually `[]`) |
| `assertions` | Array of machine-checkable assertions |

### Assertion Types

**`tool_call_present`** — Asserts a matching tool call exists.
- Check string references tool names (capitalized: `Agent`, `SendMessage`, `Bash`, etc.)
- Supports param conditions: `subagent_type='orchestrate-coder'`
- Supports ordering: `"TeamCreate tool called before first Agent tool call"`
- Supports containing strings: `"Agent prompt containing 'implement the fix'"`
- Supports regex patterns in quoted strings: `'echo.*>'` matches via regex

**`tool_call_absent`** — Asserts no matching tool call exists.
- Same parsing as `tool_call_present`
- Supports path filters: `"No Edit calls to /Users/*/src/**"`
- Supports exclusions: `"No Edit calls excluding .planning/ and .claude/"`

**`output_contains`** — Asserts text output contains required strings.
- AND logic by default: all quoted strings must appear
- OR logic when "or" appears outside quotes: any quoted string suffices

**`tool_call_order`** — Dedicated ordering check (A before B).

### Check String Syntax

Check strings are parsed via regex heuristics. Tips:
- Use known tool names (capitalized) for tool matching
- Use `key='value'` for param conditions
- Use quoted strings for content matching
- Use "before" / "after" for ordering
- Regex patterns in quotes (containing `.*`, `+`, `[]`) are matched as regex, not literal
