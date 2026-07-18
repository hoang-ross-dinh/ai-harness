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

# ─── Summary ──────────────────────────────────────────────────────────────────

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
TOTAL=$((PASS + FAIL))
echo "Results: $PASS passed, $FAIL failed / $TOTAL total"

if [[ "$FAIL" -gt 0 ]]; then
  exit 1
fi
exit 0
