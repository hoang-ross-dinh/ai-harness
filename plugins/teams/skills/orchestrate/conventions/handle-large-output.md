# Handle Large Output Convention

Build, test, coverage, and lint commands produce large output and take a long time to run. Route their output to files and grep from the files — never re-run a long command just to read its output again.

## Protocol

1. **Always redirect**: Route the output of build/test/coverage/lint commands to a `/tmp/` file:
   ```
   <long-command> > /tmp/<ticket-id>-<command-name>.txt 2>&1
   ```
   Example:
   ```
   sbt coverage test coverageReport > /tmp/proj-1234-coverage.txt 2>&1
   ```
2. **Grep, don't re-run**: When you need specific results (a failure message, a coverage number, a specific test name), `grep`/`tail` the saved file. Never re-execute the command just to extract different information from its output.
3. **One file per run**: If you re-run the command after making changes, write to a new file (or overwrite the old one) — don't mix results from different runs.

## Scope

Applies to any command whose output could saturate your context, or that takes long enough that re-running it just to grep one line would be wasteful (builds, full test suites, coverage, lint sweeps). Short, fast commands (e.g., `git status`, a single-file test) can run normally. When in doubt, redirect.

## Why This Exists

Long command output floods agent context, and re-running a 5-minute test suite to grep one line wastes both wall-clock time and tokens. The saved file is a durable, cheap-to-query record of the run.
