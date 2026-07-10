#!/usr/bin/env bash
# Integration tests for ticket-system.ts and merge-config.ts
# Runs against real beads and beans backends in a temp directory.
#
# Usage: ./run-integration.sh
# Prerequisites: bd, beans (deprecated), backlog, dolt, node 22+, git

set -euo pipefail

# ─── Paths ───────────────────────────────────────────────────────────────────

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
TICKET_SCRIPT="$SKILLS_DIR/scripts/ticket-system.ts"
MERGE_SCRIPT="$SKILLS_DIR/scripts/merge-config.ts"
CONFIG_DIR="$SCRIPT_DIR/configs"

TMPDIR_BASE="/tmp/or10-eval-$(date +%s)"

BEADS_DIR="$TMPDIR_BASE/beads-workspace"
BEANS_DIR="$TMPDIR_BASE/beans-workspace"
BACKLOG_DIR="$TMPDIR_BASE/backlog-workspace"

# ─── State ───────────────────────────────────────────────────────────────────

TESTS_RUN=0
TESTS_PASSED=0
FAILURES=0
CURRENT_SECTION=""

# Ticket IDs populated during tests
BEADS_TICKET_1=""
BEADS_TICKET_2=""
BEADS_PARENT_ID=""
BEADS_CHILD_ID=""
BEANS_TICKET_1=""
BEANS_TICKET_2=""
BACKLOG_TICKET_1=""
BACKLOG_TICKET_2=""

# ─── ID Extraction ──────────────────────────────────────────────────────────
# Beads format: "✓ Created issue: <id> — <title>"
# Beans format: "Created <id> <id>--<slug>.md"

extract_beads_id() {
  echo "$1" | grep -oE 'Created issue: [^ ]+' | sed 's/Created issue: //'
}

extract_beans_id() {
  echo "$1" | grep -oE 'Created [^ ]+' | head -1 | sed 's/Created //'
}

# Backlog format varies — try common patterns:
# "Created TASK-1" or contains "TASK-N" somewhere in output
extract_backlog_id() {
  echo "$1" | grep -oE 'TASK-[0-9]+' | head -1
}

# ─── Assertion Helpers ───────────────────────────────────────────────────────

assert_eq() {
  local actual="$1" expected="$2" label="$3"
  TESTS_RUN=$((TESTS_RUN + 1))
  if [[ "$actual" == "$expected" ]]; then
    TESTS_PASSED=$((TESTS_PASSED + 1))
    echo "  ✓ $label"
  else
    FAILURES=$((FAILURES + 1))
    echo "  ✗ FAIL: $label"
    echo "    expected: '$expected'"
    echo "    actual:   '$actual'"
  fi
}

assert_contains() {
  local haystack="$1" needle="$2" label="$3"
  TESTS_RUN=$((TESTS_RUN + 1))
  if echo "$haystack" | grep -qF "$needle"; then
    TESTS_PASSED=$((TESTS_PASSED + 1))
    echo "  ✓ $label"
  else
    FAILURES=$((FAILURES + 1))
    echo "  ✗ FAIL: $label — output missing '$needle'"
    echo "    output (first 5 lines):"
    echo "$haystack" | head -5 | sed 's/^/      /'
  fi
}

assert_not_contains() {
  local haystack="$1" needle="$2" label="$3"
  TESTS_RUN=$((TESTS_RUN + 1))
  if echo "$haystack" | grep -qF "$needle"; then
    FAILURES=$((FAILURES + 1))
    echo "  ✗ FAIL: $label — output should NOT contain '$needle'"
  else
    TESTS_PASSED=$((TESTS_PASSED + 1))
    echo "  ✓ $label"
  fi
}

assert_exit_code() {
  local actual="$1" expected="$2" label="$3"
  assert_eq "$actual" "$expected" "$label (exit=$actual)"
}

section() {
  CURRENT_SECTION="$1"
  echo ""
  echo "═══ $1 ═══"
}

# ─── Run a ticket-system.ts command, capture stdout+stderr and exit code ─────

resolve_workdir() {
  local provider="$1"
  case "$provider" in
    beads)   echo "$BEADS_DIR" ;;
    beans)   echo "$BEANS_DIR" ;;
    backlog) echo "$BACKLOG_DIR" ;;
    *)       echo "$BEANS_DIR" ;;
  esac
}

run_ticket() {
  local provider="$1"; shift
  local workdir
  workdir=$(resolve_workdir "$provider")
  local output rc
  output=$(cd "$workdir" && "$TICKET_SCRIPT" --provider "$provider" "$@" 2>&1) || true
  rc=${PIPESTATUS[0]:-$?}
  # Re-run to get the real exit code (the || true above eats it)
  (cd "$workdir" && "$TICKET_SCRIPT" --provider "$provider" "$@" >/dev/null 2>&1)
  rc=$?
  echo "$output"
  return $rc
}

# Capture both output and exit code without || true eating the code
run_ticket_with_rc() {
  local provider="$1"; shift
  local workdir
  workdir=$(resolve_workdir "$provider")
  LAST_OUTPUT=""
  LAST_RC=0
  LAST_OUTPUT=$(cd "$workdir" && "$TICKET_SCRIPT" --provider "$provider" "$@" 2>&1) && LAST_RC=0 || LAST_RC=$?
}

# ─── Setup ───────────────────────────────────────────────────────────────────

setup() {
  echo "Setting up test environment at $TMPDIR_BASE ..."

  mkdir -p "$BEADS_DIR" "$BEANS_DIR" "$BACKLOG_DIR"

  # Init beads workspace
  echo "  Initializing beads workspace..."
  (
    cd "$BEADS_DIR"
    git init -q
    git commit --allow-empty -m "init" -q
    bd init 2>&1 | tail -1
    bd dolt start 2>&1 | head -1
    bd dolt test 2>&1 | tail -1
  )

  # Init beans workspace
  echo "  Initializing beans workspace..."
  (
    cd "$BEANS_DIR"
    git init -q
    git commit --allow-empty -m "init" -q
    beans init 2>&1
  )

  # Init backlog workspace
  echo "  Initializing backlog workspace..."
  (
    cd "$BACKLOG_DIR"
    git init -q
    git commit --allow-empty -m "init" -q
    backlog init "Test Project" --defaults 2>&1 | tail -1
  )

  echo "Setup complete."
}

# ─── Teardown ────────────────────────────────────────────────────────────────

teardown() {
  echo ""
  echo "Cleaning up..."
  (cd "$BEADS_DIR" && bd dolt stop 2>/dev/null) || true
  rm -rf "$TMPDIR_BASE"
  echo "Done."
}

trap teardown EXIT

# ─── BEADS TESTS ─────────────────────────────────────────────────────────────

test_beads_infrastructure() {
  section "Beads: Infrastructure"

  run_ticket_with_rc beads precheck
  assert_exit_code "$LAST_RC" "0" "precheck exits 0"
  assert_contains "$LAST_OUTPUT" "ready" "precheck says ready"

  run_ticket_with_rc beads capabilities
  assert_exit_code "$LAST_RC" "0" "capabilities exits 0"
  assert_contains "$LAST_OUTPUT" "separateNotes: true" "capabilities: separateNotes"
  assert_contains "$LAST_OUTPUT" "depTree: true" "capabilities: depTree"
  assert_contains "$LAST_OUTPUT" "tags: true" "capabilities: tags"
}

test_beads_crud() {
  section "Beads: CRUD Lifecycle"

  # Create ticket 1
  run_ticket_with_rc beads create "Fix race condition" --type bug --priority 1 --description "Race in sub-parcel handler"
  assert_exit_code "$LAST_RC" "0" "create ticket 1"
  assert_contains "$LAST_OUTPUT" "Created issue" "create output"
  BEADS_TICKET_1=$(extract_beads_id "$LAST_OUTPUT")
  echo "    → ticket 1: $BEADS_TICKET_1"

  # Create ticket 2
  run_ticket_with_rc beads create "Add retry logic" --type task --priority 2 --description "Retry on transient failures"
  assert_exit_code "$LAST_RC" "0" "create ticket 2"
  BEADS_TICKET_2=$(extract_beads_id "$LAST_OUTPUT")
  echo "    → ticket 2: $BEADS_TICKET_2"

  # Show
  run_ticket_with_rc beads show "$BEADS_TICKET_1"
  assert_exit_code "$LAST_RC" "0" "show ticket 1"
  assert_contains "$LAST_OUTPUT" "Fix race condition" "show contains title"

  # Set-state
  run_ticket_with_rc beads set-state "$BEADS_TICKET_1" --phase coding --reason "Assigned to coder"
  assert_exit_code "$LAST_RC" "0" "set-state coding"

  run_ticket_with_rc beads set-state "$BEADS_TICKET_1" --phase review --reason "CD done"
  assert_exit_code "$LAST_RC" "0" "set-state review"

  # Comment
  run_ticket_with_rc beads comment "$BEADS_TICKET_1" "SUMMARY: Implementation complete" --author coder
  assert_exit_code "$LAST_RC" "0" "comment by coder"

  # Tag
  run_ticket_with_rc beads tag "$BEADS_TICKET_1" "review-cycle:1"
  assert_exit_code "$LAST_RC" "0" "tag add"

  run_ticket_with_rc beads tag "$BEADS_TICKET_1" "review-cycle:1" --remove
  assert_exit_code "$LAST_RC" "0" "tag remove"

  # Notes
  run_ticket_with_rc beads notes "$BEADS_TICKET_1" "QA Test Plan: verify retry logic"
  assert_exit_code "$LAST_RC" "0" "notes append"

  run_ticket_with_rc beads notes "$BEADS_TICKET_1" "Rewritten test plan" --rewrite
  assert_exit_code "$LAST_RC" "0" "notes rewrite"

  # Claim
  run_ticket_with_rc beads claim "$BEADS_TICKET_1"
  assert_exit_code "$LAST_RC" "0" "claim"

  # Close
  run_ticket_with_rc beads close "$BEADS_TICKET_1" --reason "Bug fixed and verified"
  assert_exit_code "$LAST_RC" "0" "close"
}

test_beads_list_formatting() {
  section "Beads: List/Query Formatting"

  # List should show ticket 2 (ticket 1 is closed)
  run_ticket_with_rc beads list
  assert_exit_code "$LAST_RC" "0" "list exits 0"
  assert_contains "$LAST_OUTPUT" "$BEADS_TICKET_2" "list contains ticket 2"
  assert_contains "$LAST_OUTPUT" "Total:" "list has total line"

  # Ready
  run_ticket_with_rc beads ready
  assert_exit_code "$LAST_RC" "0" "ready exits 0"

  # Blocked (none should be blocked)
  run_ticket_with_rc beads blocked
  assert_exit_code "$LAST_RC" "0" "blocked exits 0"
  assert_contains "$LAST_OUTPUT" "No blocked issues" "no blocked issues"
}

test_beads_dependencies() {
  section "Beads: Dependencies"

  # Create parent epic
  run_ticket_with_rc beads create "Epic: auth overhaul" --type epic --priority 1 --description "Rework auth flow"
  assert_exit_code "$LAST_RC" "0" "create parent"
  BEADS_PARENT_ID=$(extract_beads_id "$LAST_OUTPUT")
  echo "    → parent: $BEADS_PARENT_ID"

  # Create child
  run_ticket_with_rc beads create "Migrate JWT tokens" --type task --priority 2 --description "JWT migration" --parent "$BEADS_PARENT_ID"
  assert_exit_code "$LAST_RC" "0" "create child"
  BEADS_CHILD_ID=$(extract_beads_id "$LAST_OUTPUT")
  echo "    → child: $BEADS_CHILD_ID"

  # Add dependency: child depends on ticket 2
  run_ticket_with_rc beads add-dep "$BEADS_CHILD_ID" "$BEADS_TICKET_2"
  assert_exit_code "$LAST_RC" "0" "add-dep"

  # Blocked should now show child
  run_ticket_with_rc beads blocked
  assert_exit_code "$LAST_RC" "0" "blocked after dep"
  assert_contains "$LAST_OUTPUT" "$BEADS_CHILD_ID" "blocked shows child"

  # Dep-tree
  run_ticket_with_rc beads dep-tree "$BEADS_PARENT_ID"
  assert_exit_code "$LAST_RC" "0" "dep-tree"
}

test_beads_validation_errors() {
  section "Beads: Validation Errors"

  # Missing --type
  run_ticket_with_rc beads create "No type" --priority 1 --description "d"
  assert_exit_code "$LAST_RC" "1" "create missing --type"

  # Invalid phase
  run_ticket_with_rc beads set-state "$BEADS_TICKET_2" --phase invalid --reason "test"
  assert_exit_code "$LAST_RC" "1" "set-state invalid phase"

  # Missing --author
  run_ticket_with_rc beads comment "$BEADS_TICKET_2" "msg"
  assert_exit_code "$LAST_RC" "1" "comment missing --author"

  # Unknown command
  run_ticket_with_rc beads foobar
  assert_exit_code "$LAST_RC" "1" "unknown command"
}

# ─── BEANS TESTS ─────────────────────────────────────────────────────────────

test_beans_infrastructure() {
  section "Beans: Infrastructure"

  run_ticket_with_rc beans precheck
  assert_exit_code "$LAST_RC" "0" "precheck exits 0"
  assert_contains "$LAST_OUTPUT" "ready" "precheck says ready"

  run_ticket_with_rc beans capabilities
  assert_exit_code "$LAST_RC" "0" "capabilities exits 0"
  assert_contains "$LAST_OUTPUT" "separateNotes: false" "capabilities: separateNotes"
  assert_contains "$LAST_OUTPUT" "depTree: false" "capabilities: depTree"
  assert_contains "$LAST_OUTPUT" "tags: false" "capabilities: tags"
}

test_beans_crud() {
  section "Beans: CRUD Lifecycle"

  # Create ticket 1
  run_ticket_with_rc beans create "Fix pagination bug" --type bug --priority 2 --description "Pagination off-by-one"
  assert_exit_code "$LAST_RC" "0" "create ticket 1"
  BEANS_TICKET_1=$(extract_beans_id "$LAST_OUTPUT")
  echo "    → ticket 1: $BEANS_TICKET_1"

  # Create with external-ref
  run_ticket_with_rc beans create "Add caching layer" --type task --priority 3 --description "Redis caching" --external-ref PROJ-1234
  assert_exit_code "$LAST_RC" "0" "create with external-ref"
  BEANS_TICKET_2=$(extract_beans_id "$LAST_OUTPUT")
  echo "    → ticket 2: $BEANS_TICKET_2"

  # Show should contain Jira ref embedded in description
  run_ticket_with_rc beans show "$BEANS_TICKET_2"
  assert_exit_code "$LAST_RC" "0" "show ticket 2"
  assert_contains "$LAST_OUTPUT" "Jira: PROJ-1234" "show contains Jira ref"

  # Set-state coding
  run_ticket_with_rc beans set-state "$BEANS_TICKET_1" --phase coding --reason "Started work"
  assert_exit_code "$LAST_RC" "0" "set-state coding"

  # Set-state done (should map to completed)
  run_ticket_with_rc beans set-state "$BEANS_TICKET_1" --phase done --reason "All tests pass"
  assert_exit_code "$LAST_RC" "0" "set-state done"

  # Comment
  run_ticket_with_rc beans comment "$BEANS_TICKET_1" "SUMMARY: Review complete" --author reviewer
  assert_exit_code "$LAST_RC" "0" "comment by reviewer"

  # Claim
  run_ticket_with_rc beans claim "$BEANS_TICKET_2"
  assert_exit_code "$LAST_RC" "0" "claim"

  # Close
  run_ticket_with_rc beans close "$BEANS_TICKET_1" --reason "Bug resolved"
  assert_exit_code "$LAST_RC" "0" "close"
}

test_beans_capability_gating() {
  section "Beans: Capability Gating"

  # notes not supported
  run_ticket_with_rc beans notes "$BEANS_TICKET_2" "test plan content"
  assert_exit_code "$LAST_RC" "1" "notes returns exit 1"
  assert_contains "$LAST_OUTPUT" "not supported" "notes stderr"

  # dep-tree not supported
  run_ticket_with_rc beans dep-tree "$BEANS_TICKET_2"
  assert_exit_code "$LAST_RC" "1" "dep-tree returns exit 1"
  assert_contains "$LAST_OUTPUT" "not supported" "dep-tree stderr"

  # tag not supported
  run_ticket_with_rc beans tag "$BEANS_TICKET_2" "review-cycle:1"
  assert_exit_code "$LAST_RC" "1" "tag returns exit 1"
  assert_contains "$LAST_OUTPUT" "not supported" "tag stderr"
}

test_beans_validation_errors() {
  section "Beans: Validation Errors"

  # Missing --type
  run_ticket_with_rc beans create "No type" --priority 1 --description "d"
  assert_exit_code "$LAST_RC" "1" "create missing --type"

  # Missing --reason on close
  run_ticket_with_rc beans close "$BEANS_TICKET_2"
  assert_exit_code "$LAST_RC" "1" "close missing --reason"

  # Missing id on show
  run_ticket_with_rc beans show
  assert_exit_code "$LAST_RC" "1" "show missing id"
}

# ─── MERGE-CONFIG TESTS ─────────────────────────────────────────────────────

run_merge() {
  LAST_OUTPUT=""
  LAST_RC=0
  LAST_OUTPUT=$("$MERGE_SCRIPT" "$@" 2>&1) && LAST_RC=0 || LAST_RC=$?
}

test_merge_model_override() {
  section "Merge-config: Model Override"

  run_merge "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-models.yaml"
  assert_exit_code "$LAST_RC" "0" "merge exits 0"
  # cd.model should be opus (overridden)
  assert_contains "$LAST_OUTPUT" "model: opus" "cd.model overridden to opus"
  # r.model should still be opus (preserved from base)
  # Check that reviewer role is still present
  assert_contains "$LAST_OUTPUT" "name: reviewer" "r role preserved"
}

test_merge_array_replacement() {
  section "Merge-config: Array Replacement"

  run_merge "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-arrays.yaml"
  assert_exit_code "$LAST_RC" "0" "merge exits 0"
  # Should have only step-tracking, NOT implement-with-notes
  assert_contains "$LAST_OUTPUT" "step-tracking" "array has step-tracking"
  assert_not_contains "$LAST_OUTPUT" "implement-with-notes" "array replaced (no implement-with-notes)"
}

test_merge_nested_addition() {
  section "Merge-config: Nested Addition"

  run_merge "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-nested.yaml"
  assert_exit_code "$LAST_RC" "0" "merge exits 0"
  # qa role added
  assert_contains "$LAST_OUTPUT" "model: haiku" "qa.model added"
  # cd and r preserved
  assert_contains "$LAST_OUTPUT" "name: coder" "cd role preserved"
  assert_contains "$LAST_OUTPUT" "name: reviewer" "r role preserved"
}

test_merge_empty_override() {
  section "Merge-config: Empty Override"

  run_merge "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-empty.yaml"
  assert_exit_code "$LAST_RC" "0" "merge exits 0"
  # base values preserved
  assert_contains "$LAST_OUTPUT" "bash_timeout: 300000" "bash_timeout preserved"
  assert_contains "$LAST_OUTPUT" "provider: beads" "provider preserved"
}

test_merge_scalar_override() {
  section "Merge-config: Scalar Override"

  run_merge "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-scalar.yaml"
  assert_exit_code "$LAST_RC" "0" "merge exits 0"
  assert_contains "$LAST_OUTPUT" "bash_timeout: 600000" "bash_timeout overridden"
}

test_merge_provider_override() {
  section "Merge-config: Provider Override"

  run_merge "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-provider.yaml"
  assert_exit_code "$LAST_RC" "0" "merge exits 0"
  assert_contains "$LAST_OUTPUT" "provider: beans" "provider overridden to beans"
  assert_contains "$LAST_OUTPUT" "fallback: beans" "fallback preserved from base"
}

test_merge_roundtrip() {
  section "Merge-config: Round-trip Validity"

  # Merged output should be parseable YAML — merge it with itself
  local merged
  merged=$("$MERGE_SCRIPT" "$CONFIG_DIR/base.yaml" "$CONFIG_DIR/override-models.yaml" 2>&1)
  local rc=$?
  assert_exit_code "$rc" "0" "first merge"

  # Write merged to temp file, merge with empty → should produce same output
  local tmpmerged="$TMPDIR_BASE/roundtrip.yaml"
  echo "$merged" > "$tmpmerged"
  run_merge "$tmpmerged" "$CONFIG_DIR/override-empty.yaml"
  assert_exit_code "$LAST_RC" "0" "roundtrip merge exits 0"
  assert_contains "$LAST_OUTPUT" "model: opus" "roundtrip preserves overridden value"
}

# ─── BACKLOG TESTS ───────────────────────────────────────────────────────────

test_backlog_infrastructure() {
  section "Backlog: Infrastructure"

  run_ticket_with_rc backlog precheck
  assert_exit_code "$LAST_RC" "0" "precheck exits 0"
  assert_contains "$LAST_OUTPUT" "ready" "precheck says ready"

  run_ticket_with_rc backlog capabilities
  assert_exit_code "$LAST_RC" "0" "capabilities exits 0"
  assert_contains "$LAST_OUTPUT" "separateNotes: true" "capabilities: separateNotes"
  assert_contains "$LAST_OUTPUT" "commentsChannel: immutable" "capabilities: commentsChannel"
}

test_backlog_crud() {
  section "Backlog: CRUD Lifecycle"

  # Create ticket 1
  run_ticket_with_rc backlog create "Fix race condition" --type bug --priority 1 --description "Race in handler"
  assert_exit_code "$LAST_RC" "0" "create ticket 1"
  BACKLOG_TICKET_1=$(extract_backlog_id "$LAST_OUTPUT")
  echo "    → ticket 1: $BACKLOG_TICKET_1"

  # Create ticket 2
  run_ticket_with_rc backlog create "Add retry logic" --type task --priority 2 --description "Retry on failures"
  assert_exit_code "$LAST_RC" "0" "create ticket 2"
  BACKLOG_TICKET_2=$(extract_backlog_id "$LAST_OUTPUT")
  echo "    → ticket 2: $BACKLOG_TICKET_2"

  # Show
  run_ticket_with_rc backlog show "$BACKLOG_TICKET_1"
  assert_exit_code "$LAST_RC" "0" "show ticket 1"
  assert_contains "$LAST_OUTPUT" "Fix race condition" "show contains title"

  # Set-state coding
  run_ticket_with_rc backlog set-state "$BACKLOG_TICKET_1" --phase coding --reason "Assigned to coder"
  assert_exit_code "$LAST_RC" "0" "set-state coding"

  # Verify 1:1 status mapping — review maps to "Review", not "In Progress"
  run_ticket_with_rc backlog set-state "$BACKLOG_TICKET_2" --phase review --reason "CD done"
  assert_exit_code "$LAST_RC" "0" "set-state review"
  run_ticket_with_rc backlog show "$BACKLOG_TICKET_2"
  assert_contains "$LAST_OUTPUT" "Review" "status is Review (not In Progress)"
  assert_not_contains "$LAST_OUTPUT" "In Progress" "no In Progress status"

  # Comment
  run_ticket_with_rc backlog comment "$BACKLOG_TICKET_1" "SUMMARY: Implementation complete" --author coder
  assert_exit_code "$LAST_RC" "0" "comment by coder"

  run_ticket_with_rc backlog comment "$BACKLOG_TICKET_1" "VERDICT: APPROVED" --author reviewer
  assert_exit_code "$LAST_RC" "0" "comment by reviewer"

  # Tag (label)
  run_ticket_with_rc backlog tag "$BACKLOG_TICKET_1" "review-cycle:1"
  assert_exit_code "$LAST_RC" "0" "tag add (label)"

  run_ticket_with_rc backlog tag "$BACKLOG_TICKET_1" "review-cycle:1" --remove
  assert_exit_code "$LAST_RC" "0" "tag remove (label)"

  # Notes
  run_ticket_with_rc backlog notes "$BACKLOG_TICKET_1" "QA Test Plan: verify retry"
  assert_exit_code "$LAST_RC" "0" "notes append"

  run_ticket_with_rc backlog notes "$BACKLOG_TICKET_1" "Rewritten test plan" --rewrite
  assert_exit_code "$LAST_RC" "0" "notes rewrite"

  # Claim
  run_ticket_with_rc backlog claim "$BACKLOG_TICKET_1"
  assert_exit_code "$LAST_RC" "0" "claim"

  # Close
  run_ticket_with_rc backlog close "$BACKLOG_TICKET_1" --reason "Bug fixed and verified"
  assert_exit_code "$LAST_RC" "0" "close"
}

test_backlog_list() {
  section "Backlog: List/Query"

  run_ticket_with_rc backlog list
  assert_exit_code "$LAST_RC" "0" "list exits 0"

  run_ticket_with_rc backlog ready
  assert_exit_code "$LAST_RC" "0" "ready exits 0"

  run_ticket_with_rc backlog blocked
  assert_exit_code "$LAST_RC" "0" "blocked exits 0"
}

test_backlog_dependencies() {
  section "Backlog: Dependencies"

  run_ticket_with_rc backlog add-dep "$BACKLOG_TICKET_2" "$BACKLOG_TICKET_1"
  assert_exit_code "$LAST_RC" "0" "add-dep"

  run_ticket_with_rc backlog dep-tree "$BACKLOG_TICKET_1"
  assert_exit_code "$LAST_RC" "0" "dep-tree (sequence list)"
}

test_backlog_comments() {
  section "Backlog: Comments Command"

  # Create a sample ticket with multiple comments from different roles
  run_ticket_with_rc backlog create "Comments test ticket" --type task --priority 2 --description "For testing comments JSON"
  assert_exit_code "$LAST_RC" "0" "create comments test ticket"
  local COMMENTS_TICKET
  COMMENTS_TICKET=$(extract_backlog_id "$LAST_OUTPUT")
  echo "    → comments ticket: $COMMENTS_TICKET"

  run_ticket_with_rc backlog comment "$COMMENTS_TICKET" "SUMMARY: Started implementation" --author coder
  assert_exit_code "$LAST_RC" "0" "add coder comment"

  run_ticket_with_rc backlog comment "$COMMENTS_TICKET" "VERDICT: APPROVED" --author reviewer
  assert_exit_code "$LAST_RC" "0" "add reviewer comment"

  run_ticket_with_rc backlog comment "$COMMENTS_TICKET" "All tests pass" --author qc
  assert_exit_code "$LAST_RC" "0" "add qc comment"

  # Plain text
  run_ticket_with_rc backlog comments "$COMMENTS_TICKET"
  assert_exit_code "$LAST_RC" "0" "comments plain text exits 0"
  assert_contains "$LAST_OUTPUT" "coder" "plain text has coder"
  assert_contains "$LAST_OUTPUT" "reviewer" "plain text has reviewer"

  # JSON
  run_ticket_with_rc backlog comments "$COMMENTS_TICKET" --json
  assert_exit_code "$LAST_RC" "0" "comments --json exits 0"
  assert_contains "$LAST_OUTPUT" '"author"' "json has author field"
  assert_contains "$LAST_OUTPUT" '"text"' "json has text field"
  assert_contains "$LAST_OUTPUT" '"coder"' "json has coder author"
  assert_contains "$LAST_OUTPUT" '"reviewer"' "json has reviewer author"
  assert_contains "$LAST_OUTPUT" '"qc"' "json has qc author"
  assert_contains "$LAST_OUTPUT" "SUMMARY: Started implementation" "json preserves full text"
}

test_backlog_validation_errors() {
  section "Backlog: Validation Errors"

  # Missing --type
  run_ticket_with_rc backlog create "No type" --priority 1 --description "d"
  assert_exit_code "$LAST_RC" "1" "create missing --type"

  # Invalid phase
  run_ticket_with_rc backlog set-state "$BACKLOG_TICKET_2" --phase invalid --reason "test"
  assert_exit_code "$LAST_RC" "1" "set-state invalid phase"

  # Missing --author
  run_ticket_with_rc backlog comment "$BACKLOG_TICKET_2" "msg"
  assert_exit_code "$LAST_RC" "1" "comment missing --author"
}

# ─── COMMENTS TESTS (cross-provider) ────────────────────────────────────────

test_beads_comments() {
  section "Beads: Comments Command"

  run_ticket_with_rc beads comments "$BEADS_TICKET_2"
  assert_exit_code "$LAST_RC" "0" "comments plain text exits 0"

  run_ticket_with_rc beads comments "$BEADS_TICKET_2" --json
  assert_exit_code "$LAST_RC" "0" "comments --json exits 0"
}

# ─── CLI VALIDATION TESTS (provider-independent) ────────────────────────────

test_cli_validation() {
  section "CLI: Global Validation"

  # No provider
  LAST_OUTPUT=$("$TICKET_SCRIPT" list 2>&1) && LAST_RC=0 || LAST_RC=$?
  assert_exit_code "$LAST_RC" "1" "no provider → exit 1"
  assert_contains "$LAST_OUTPUT" "No provider" "no provider error message"

  # Invalid provider
  LAST_OUTPUT=$("$TICKET_SCRIPT" --provider sqlite list 2>&1) && LAST_RC=0 || LAST_RC=$?
  assert_exit_code "$LAST_RC" "1" "invalid provider → exit 1"

  # --help
  LAST_OUTPUT=$("$TICKET_SCRIPT" --help 2>&1) && LAST_RC=0 || LAST_RC=$?
  assert_exit_code "$LAST_RC" "0" "--help exits 0"
  assert_contains "$LAST_OUTPUT" "Usage:" "--help shows usage"

  # No command (shows help)
  LAST_OUTPUT=$("$TICKET_SCRIPT" --provider beads 2>&1) && LAST_RC=0 || LAST_RC=$?
  assert_exit_code "$LAST_RC" "0" "no command shows help"
}

# ─── Main ────────────────────────────────────────────────────────────────────

main() {
  echo "╔═══════════════════════════════════════════════════════════╗"
  echo "║  orchestrate-v10 Integration Tests                       ║"
  echo "╚═══════════════════════════════════════════════════════════╝"
  echo ""

  setup

  # Beads tests
  test_beads_infrastructure
  test_beads_crud
  test_beads_list_formatting
  test_beads_dependencies
  test_beads_validation_errors

  # Beans tests (deprecated provider)
  test_beans_infrastructure
  test_beans_crud
  test_beans_capability_gating
  test_beans_validation_errors

  # Backlog tests
  test_backlog_infrastructure
  test_backlog_crud
  test_backlog_list
  test_backlog_dependencies
  test_backlog_comments
  test_backlog_validation_errors

  # Comments tests (cross-provider)
  test_beads_comments

  # Merge-config tests
  test_merge_model_override
  test_merge_array_replacement
  test_merge_nested_addition
  test_merge_empty_override
  test_merge_scalar_override
  test_merge_provider_override
  test_merge_roundtrip

  # CLI validation tests
  test_cli_validation

  # Summary
  echo ""
  echo "═══════════════════════════════════════════════════════════"
  echo "Results: $TESTS_PASSED/$TESTS_RUN passed, $FAILURES failed"
  echo "═══════════════════════════════════════════════════════════"

  if [[ $FAILURES -gt 0 ]]; then
    echo "FAILED"
    exit 1
  else
    echo "ALL PASSED"
    exit 0
  fi
}

main "$@"
