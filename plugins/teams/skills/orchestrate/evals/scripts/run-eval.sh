#!/usr/bin/env bash
# run-eval.sh — Eval runner for orchestrate skill
# Runs extract-tool-calls.ts + verify-assertions.ts against a transcript.
#
# Usage:
#   ./run-eval.sh <eval-id|all> <transcript.jsonl>
#   ./run-eval.sh --help
#
# Examples:
#   ./run-eval.sh 1 /tmp/transcript-eval-1.jsonl
#   ./run-eval.sh all /tmp/transcript-all.jsonl

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
EVALS_JSON="$(cd "$SCRIPT_DIR/.." && pwd)/evals.json"
EXTRACT="$SCRIPT_DIR/extract-tool-calls.ts"
VERIFY="$SCRIPT_DIR/verify-assertions.ts"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

usage() {
  cat <<'EOF'
Usage: run-eval.sh <eval-id|all> <transcript.jsonl>

Arguments:
  eval-id          Numeric eval ID from evals.json, or "all" to run all evals
  transcript.jsonl Path to a Claude Code agent transcript in JSONL format

The transcript is the raw JSONL output from a Claude Code session where the
orchestrate skill was invoked with the eval's prompt.

Pipeline:
  1. extract-tool-calls.ts extracts tool calls and text output from the transcript
  2. verify-assertions.ts checks the eval's assertions against the extracted data
  3. Results are printed with pass/fail per assertion and an aggregate summary

Exit code: 0 if all assertions pass, 1 if any fail or error occurs.
EOF
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" || $# -lt 2 ]]; then
  usage
  exit 0
fi

EVAL_ID="$1"
TRANSCRIPT="$2"

if [[ ! -f "$TRANSCRIPT" ]]; then
  echo -e "${RED}Error: transcript file not found: $TRANSCRIPT${NC}" >&2
  exit 1
fi

if [[ ! -f "$EVALS_JSON" ]]; then
  echo -e "${RED}Error: evals.json not found: $EVALS_JSON${NC}" >&2
  exit 1
fi

# Extract tool calls once (shared across all eval runs)
TMPDIR=$(mktemp -d)
trap 'rm -rf "$TMPDIR"' EXIT

TOOL_CALLS="$TMPDIR/tool-calls.jsonl"
STDERR_EXTRACT="$TMPDIR/stderr-extract.log"
node --experimental-strip-types "$EXTRACT" "$TRANSCRIPT" > "$TOOL_CALLS" 2>"$STDERR_EXTRACT"
if [[ $? -ne 0 && -s "$STDERR_EXTRACT" ]]; then
  echo -e "${YELLOW}extract-tool-calls stderr:${NC}" >&2
  cat "$STDERR_EXTRACT" >&2
fi

if [[ ! -s "$TOOL_CALLS" ]]; then
  echo -e "${YELLOW}Warning: extract-tool-calls produced no output from transcript${NC}" >&2
fi

TOTAL_EVALS=0
PASSED_EVALS=0
FAILED_EVALS=0

run_single_eval() {
  local eval_id="$1"

  # Extract single eval metadata from evals.json
  local eval_meta="$TMPDIR/eval-$eval_id.json"
  node -e "
    const data = JSON.parse(require('fs').readFileSync('$EVALS_JSON', 'utf8'));
    const ev = data.evals.find(e => e.id === $eval_id);
    if (!ev) { process.stderr.write('Eval ID $eval_id not found\n'); process.exit(1); }
    const meta = { eval_id: ev.id, eval_name: ev.name, prompt: ev.prompt, assertions: ev.assertions };
    process.stdout.write(JSON.stringify(meta, null, 2));
  " > "$eval_meta" 2>"$TMPDIR/stderr-meta-$eval_id.log"

  if [[ ! -s "$eval_meta" ]]; then
    echo -e "  ${RED}Error: eval ID $eval_id not found in evals.json${NC}" >&2
    return 1
  fi

  local eval_name
  eval_name=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$eval_meta','utf8')).eval_name)")

  # Run verification
  local grading="$TMPDIR/grading-$eval_id.json"
  local stderr_verify="$TMPDIR/stderr-verify-$eval_id.log"
  node --experimental-strip-types "$VERIFY" "$TOOL_CALLS" "$eval_meta" > "$grading" 2>"$stderr_verify"
  if [[ $? -ne 0 && -s "$stderr_verify" ]]; then
    echo -e "  ${YELLOW}verify-assertions stderr:${NC}" >&2
    cat "$stderr_verify" >&2
  fi

  # Parse and display results
  local passed failed total pass_rate
  passed=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$grading','utf8')).summary.passed)")
  failed=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$grading','utf8')).summary.failed)")
  total=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$grading','utf8')).summary.total)")
  pass_rate=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$grading','utf8')).summary.pass_rate)")

  TOTAL_EVALS=$((TOTAL_EVALS + 1))

  if [[ "$failed" == "0" ]]; then
    echo -e "  ${GREEN}✓${NC} ${BOLD}[$eval_id] $eval_name${NC} — ${GREEN}$passed/$total passed${NC}"
    PASSED_EVALS=$((PASSED_EVALS + 1))
  else
    echo -e "  ${RED}✗${NC} ${BOLD}[$eval_id] $eval_name${NC} — ${RED}$failed/$total failed${NC}"
    FAILED_EVALS=$((FAILED_EVALS + 1))

    # Show individual assertion failures
    node -e "
      const g = JSON.parse(require('fs').readFileSync('$grading','utf8'));
      for (const e of g.expectations) {
        if (e.passed === false) {
          console.log('    ${RED}✗${NC} ' + e.text);
          console.log('      ${YELLOW}Evidence:${NC} ' + e.evidence);
        } else if (e.passed === null) {
          console.log('    ${YELLOW}?${NC} ' + e.text + ' (manual review needed)');
        }
      }
    "
  fi

  return 0
}

echo -e "${CYAN}${BOLD}Orchestrate Eval Runner${NC}"
echo -e "${CYAN}Transcript: $TRANSCRIPT${NC}"
echo ""

if [[ "$EVAL_ID" == "all" ]]; then
  # Get all eval IDs
  eval_ids=$(node -e "
    const data = JSON.parse(require('fs').readFileSync('$EVALS_JSON', 'utf8'));
    console.log(data.evals.map(e => e.id).join(' '));
  ")

  for id in $eval_ids; do
    run_single_eval "$id" || true
  done
else
  run_single_eval "$EVAL_ID" || true
fi

echo ""
echo -e "${BOLD}Summary:${NC} ${GREEN}$PASSED_EVALS passed${NC}, ${RED}$FAILED_EVALS failed${NC} / $TOTAL_EVALS total"

if [[ "$FAILED_EVALS" -gt 0 ]]; then
  exit 1
fi
exit 0
