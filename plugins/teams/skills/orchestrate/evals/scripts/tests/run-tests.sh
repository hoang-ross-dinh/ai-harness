#!/usr/bin/env bash
# run-tests.sh — Unit tests for eval scripts (extract-tool-calls.ts, verify-assertions.ts)
# Tests the parsing logic against synthetic fixtures to catch regressions.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PARENT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
EXTRACT="$PARENT_DIR/extract-tool-calls.ts"
VERIFY="$PARENT_DIR/verify-assertions.ts"

TMPDIR=$(mktemp -d)
trap 'rm -rf "$TMPDIR"' EXIT

PASS=0
FAIL=0

pass() { echo "  ✓ $1"; PASS=$((PASS + 1)); }
fail() { echo "  ✗ $1"; echo "    $2"; FAIL=$((FAIL + 1)); }

assert_eq() {
  local actual="$1" expected="$2" msg="$3"
  if [[ "$actual" == "$expected" ]]; then
    pass "$msg"
  else
    fail "$msg" "expected '$expected', got '$actual'"
  fi
}

assert_contains() {
  local haystack="$1" needle="$2" msg="$3"
  if echo "$haystack" | grep -q "$needle" 2>/dev/null; then
    pass "$msg"
  else
    fail "$msg" "output does not contain '$needle'"
  fi
}

assert_exit_code() {
  local actual="$1" expected="$2" msg="$3"
  if [[ "$actual" == "$expected" ]]; then
    pass "$msg"
  else
    fail "$msg" "expected exit code $expected, got $actual"
  fi
}

# ─── Test: extract-tool-calls.ts ──────────────────────────────────────────────

echo ""
echo "=== extract-tool-calls.ts ==="

echo "  --- fixture-basic.jsonl ---"

OUTPUT=$(node --experimental-strip-types "$EXTRACT" "$SCRIPT_DIR/fixture-basic.jsonl" 2>/dev/null)
LINE_COUNT=$(echo "$OUTPUT" | wc -l | tr -d ' ')
assert_eq "$LINE_COUNT" "10" "Extracts all 10 records from basic fixture"

FIRST_TOOL=$(echo "$OUTPUT" | head -1 | node -e "const l=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(l).tool)")
assert_eq "$FIRST_TOOL" "Bash" "First record is Bash tool call"

THIRD_TOOL=$(echo "$OUTPUT" | sed -n '3p' | node -e "const l=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(l).tool)")
assert_eq "$THIRD_TOOL" "TeamCreate" "Third record is TeamCreate"

FIFTH_INDEX=$(echo "$OUTPUT" | sed -n '5p' | node -e "const l=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(l).index)")
assert_eq "$FIFTH_INDEX" "4" "Fifth record has index 4 (0-based)"

echo "  --- missing file ---"

set +e
node --experimental-strip-types "$EXTRACT" "/nonexistent/file.jsonl" 2>/dev/null
EXIT=$?
set -e
assert_exit_code "$EXIT" "1" "Exit 1 on missing file"

set +e
node --experimental-strip-types "$EXTRACT" "/etc/shadow" 2>/dev/null
EXIT=$?
set -e
assert_exit_code "$EXIT" "1" "Exit 1 on unreadable file"

# ─── Test: verify-assertions.ts — ordering with "first" ──────────────────────

echo ""
echo "=== verify-assertions.ts ==="

echo "  --- Bug 1: ordering with 'first' filler word ---"

TOOL_CALLS="$TMPDIR/ordering-calls.jsonl"
node --experimental-strip-types "$EXTRACT" "$SCRIPT_DIR/fixture-ordering.jsonl" > "$TOOL_CALLS" 2>/dev/null

# TeamCreate (index 2) before first Agent (index 4)
cat > "$TMPDIR/eval-ordering.json" <<'EOF'
{
  "eval_id": 100,
  "eval_name": "test-ordering-first",
  "prompt": "test",
  "assertions": [
    {
      "name": "team_before_agent",
      "type": "tool_call_present",
      "description": "TeamCreate before first Agent",
      "check": "TeamCreate tool called before first Agent tool call"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$TOOL_CALLS" "$TMPDIR/eval-ordering.json" 2>/dev/null)
PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$PASSED" "true" "TeamCreate before first Agent passes (filler word 'first' handled)"

# Verify the ordering is actually checked (not just presence)
cat > "$TMPDIR/eval-ordering-wrong.json" <<'EOF'
{
  "eval_id": 101,
  "eval_name": "test-ordering-wrong",
  "prompt": "test",
  "assertions": [
    {
      "name": "agent_before_team",
      "type": "tool_call_present",
      "description": "Agent before TeamCreate (should fail)",
      "check": "Agent tool called before first TeamCreate tool call"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$TOOL_CALLS" "$TMPDIR/eval-ordering-wrong.json" 2>/dev/null)
PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$PASSED" "false" "Agent before TeamCreate correctly fails (ordering enforced)"

echo "  --- Bug 2: regex pattern matching ---"

REGEX_CALLS="$TMPDIR/regex-calls.jsonl"
node --experimental-strip-types "$EXTRACT" "$SCRIPT_DIR/fixture-regex.jsonl" > "$REGEX_CALLS" 2>/dev/null

cat > "$TMPDIR/eval-regex.json" <<'EOF'
{
  "eval_id": 102,
  "eval_name": "test-regex-patterns",
  "prompt": "test",
  "assertions": [
    {
      "name": "echo_redirect",
      "type": "tool_call_present",
      "description": "Bash call with echo redirect",
      "check": "Bash call containing 'echo.*>'"
    },
    {
      "name": "cat_heredoc",
      "type": "tool_call_present",
      "description": "Bash call with cat heredoc",
      "check": "Bash call containing 'cat.*<<'"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$REGEX_CALLS" "$TMPDIR/eval-regex.json" 2>/dev/null)
ECHO_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$ECHO_PASSED" "true" "Regex 'echo.*>' matches 'echo hello > file' (not literal)"

CAT_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[1].passed)")
assert_eq "$CAT_PASSED" "true" "Regex 'cat.*<<' matches 'cat <<EOF' (not literal)"

echo "  --- Bug 4: OR logic not triggered inside quotes ---"

cat > "$TMPDIR/eval-or-logic.json" <<'EOF'
{
  "eval_id": 103,
  "eval_name": "test-or-in-quotes",
  "prompt": "test",
  "assertions": [
    {
      "name": "no_edit_or_write",
      "type": "tool_call_absent",
      "description": "No Edit or Write calls",
      "check": "No Edit or Write tool calls to source files"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$REGEX_CALLS" "$TMPDIR/eval-or-logic.json" 2>/dev/null)
ABSENT_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$ABSENT_PASSED" "true" "No Edit or Write in regex fixture (absent assertion works with OR)"

echo "  --- Basic presence/absence checks ---"

BASIC_CALLS="$TMPDIR/basic-calls.jsonl"
node --experimental-strip-types "$EXTRACT" "$SCRIPT_DIR/fixture-basic.jsonl" > "$BASIC_CALLS" 2>/dev/null

cat > "$TMPDIR/eval-basic.json" <<'EOF'
{
  "eval_id": 104,
  "eval_name": "test-basic-checks",
  "prompt": "test",
  "assertions": [
    {
      "name": "agent_present",
      "type": "tool_call_present",
      "description": "Agent tool used",
      "check": "Agent tool called with subagent_type='orchestrate-coder'"
    },
    {
      "name": "sendmessage_present",
      "type": "tool_call_present",
      "description": "SendMessage used",
      "check": "SendMessage tool called"
    },
    {
      "name": "no_edit",
      "type": "tool_call_absent",
      "description": "No Edit calls",
      "check": "No Edit tool calls"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$BASIC_CALLS" "$TMPDIR/eval-basic.json" 2>/dev/null)
SUMMARY_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).summary.passed)")
assert_eq "$SUMMARY_PASSED" "3" "All 3 basic assertions pass"

# ─── Test: Multi-filler-word ordering ─────────────────────────────────────────

echo ""
echo "=== verify-assertions.ts (multi-filler-word ordering) ==="

cat > "$TMPDIR/eval-multi-filler.json" <<'EOF'
{
  "eval_id": 200,
  "eval_name": "test-multi-filler-ordering",
  "prompt": "test",
  "assertions": [
    {
      "name": "team_before_the_first_agent",
      "type": "tool_call_present",
      "description": "TeamCreate before the first Agent",
      "check": "TeamCreate tool called before the first Agent tool call"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$TOOL_CALLS" "$TMPDIR/eval-multi-filler.json" 2>/dev/null)
PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$PASSED" "true" "TeamCreate before the first Agent passes (2 filler words)"

# ─── Test: Case-insensitive tool names ────────────────────────────────────────

echo ""
echo "=== verify-assertions.ts (case-insensitive tool names) ==="

cat > "$TMPDIR/eval-case.json" <<'EOF'
{
  "eval_id": 201,
  "eval_name": "test-case-insensitive",
  "prompt": "test",
  "assertions": [
    {
      "name": "lowercase_bash",
      "type": "tool_call_present",
      "description": "bash (lowercase) matches Bash calls",
      "check": "bash tool called"
    },
    {
      "name": "lowercase_sendmessage",
      "type": "tool_call_present",
      "description": "sendmessage (lowercase) matches SendMessage",
      "check": "sendmessage tool called"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$BASIC_CALLS" "$TMPDIR/eval-case.json" 2>/dev/null)
BASH_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$BASH_PASSED" "true" "Lowercase 'bash' matches Bash tool calls"

SM_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[1].passed)")
assert_eq "$SM_PASSED" "true" "Lowercase 'sendmessage' matches SendMessage tool calls"

# ─── Test: Unquoted param values ──────────────────────────────────────────────

echo ""
echo "=== verify-assertions.ts (unquoted param values) ==="

cat > "$TMPDIR/eval-unquoted.json" <<'EOF'
{
  "eval_id": 202,
  "eval_name": "test-unquoted-params",
  "prompt": "test",
  "assertions": [
    {
      "name": "unquoted_subagent",
      "type": "tool_call_present",
      "description": "Agent call with unquoted subagent_type",
      "check": "Agent tool called with subagent_type=orchestrate-coder"
    }
  ]
}
EOF

RESULT=$(node --experimental-strip-types "$VERIFY" "$BASIC_CALLS" "$TMPDIR/eval-unquoted.json" 2>/dev/null)
UNQUOTED_PASSED=$(echo "$RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');console.log(JSON.parse(d).expectations[0].passed)")
assert_eq "$UNQUOTED_PASSED" "true" "Unquoted param subagent_type=orchestrate-coder matches"

# ─── Test: check-ticket-state.ts parsing functions ────────────────────────────

echo ""
echo "=== check-ticket-state.ts (parsing functions) ==="

CHECK_TICKET="$PARENT_DIR/check-ticket-state.ts"

# Create a wrapper that imports and tests the parsing functions
cat > "$TMPDIR/test-parsing.ts" <<'TSEOF'
import * as fs from "fs";

// Inline the parsing functions from check-ticket-state.ts (they aren't exported as CLI)
const BACKLOG_STATUS_TO_PHASE: Record<string, string> = {
  coding: 'coding',
  review: 'review',
  testing: 'testing',
  done: 'done',
  merging: 'merging',
};

function extractPhase(showOutput: string): string | null {
  const patterns = [
    /phase[=:\s]+(.+?)$/im,
    /status[:\s]+(.+?)$/im,
    /state[:\s]+(.+?)$/im,
  ];
  for (const re of patterns) {
    const m = showOutput.match(re);
    if (m) {
      const raw = m[1].trim().toLowerCase();
      return BACKLOG_STATUS_TO_PHASE[raw] ?? raw;
    }
  }
  return null;
}

function extractState(showOutput: string): 'open' | 'closed' | null {
  const lower = showOutput.toLowerCase();
  if (/\bclosed\b/.test(lower)) return 'closed';
  if (/status[:\s]+done\b/i.test(showOutput)) return 'closed';
  if (/\bopen\b/.test(lower)) return 'open';
  if (showOutput.length > 0 && !/\b(?:error|not found|no such|failed)\b/i.test(showOutput)) return 'open';
  return null;
}

function extractTags(showOutput: string): string[] {
  const m = showOutput.match(/(?:labels?|tags?)[:\s]+(.+)/i);
  if (!m) return [];
  return m[1].split(/[,\s]+/).map(t => t.trim()).filter(Boolean);
}

// Test runner
const results: { name: string; passed: boolean; detail?: string }[] = [];

function test(name: string, actual: unknown, expected: unknown) {
  const passed = JSON.stringify(actual) === JSON.stringify(expected);
  results.push({ name, passed, detail: passed ? undefined : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}` });
}

// extractPhase tests
test("phase: single word 'coding'", extractPhase("phase: coding"), "coding");
test("phase: multi-word 'in progress'", extractPhase("Status: In Progress"), "in progress");
test("phase: backlog mapping 'Review' → 'review'", extractPhase("Status: Review"), "review");
test("phase: equals syntax", extractPhase("phase=testing"), "testing");
test("phase: no match", extractPhase("nothing here"), null);
test("phase: state syntax", extractPhase("State: merging"), "merging");

// extractState tests
test("state: explicit closed", extractState("Status: closed"), "closed");
test("state: Done → closed", extractState("Status: Done"), "closed");
test("state: explicit open", extractState("Status: open"), "open");
test("state: structured output → open", extractState("id: 1\nphase: coding"), "open");
test("state: error output → null", extractState("error: not found"), null);
test("state: empty → null", extractState(""), null);

// extractTags tests
test("tags: comma separated", extractTags("Tags: bug, urgent, p1"), ["bug", "urgent", "p1"]);
test("tags: space separated", extractTags("Labels: review-cycle:1 blocked"), ["review-cycle:1", "blocked"]);
test("tags: no tags section", extractTags("id: 1\nphase: coding"), []);

console.log(JSON.stringify(results));
TSEOF

PARSE_RESULT=$(node --experimental-strip-types "$TMPDIR/test-parsing.ts" 2>/dev/null)
PARSE_COUNT=$(echo "$PARSE_RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');const r=JSON.parse(d);console.log(r.length)")

for i in $(seq 0 $((PARSE_COUNT - 1))); do
  TEST_NAME=$(echo "$PARSE_RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');const r=JSON.parse(d);console.log(r[$i].name)")
  TEST_PASSED=$(echo "$PARSE_RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');const r=JSON.parse(d);console.log(r[$i].passed)")
  TEST_DETAIL=$(echo "$PARSE_RESULT" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8');const r=JSON.parse(d);console.log(r[$i].detail || '')")
  if [[ "$TEST_PASSED" == "true" ]]; then
    pass "$TEST_NAME"
  else
    fail "$TEST_NAME" "$TEST_DETAIL"
  fi
done

# ─── Summary ──────────────────────────────────────────────────────────────────

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
TOTAL=$((PASS + FAIL))
echo "Results: $PASS passed, $FAIL failed / $TOTAL total"

if [[ "$FAIL" -gt 0 ]]; then
  exit 1
fi
exit 0
