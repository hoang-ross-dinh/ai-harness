#!/usr/bin/env -S node --experimental-strip-types
// check-ticket-state.ts — Post-eval ticket system state verifier
// Run: ./check-ticket-state.ts --provider <beads|backlog> --ticket <id> --checks <checks.json>

const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

// ─── Types ───────────────────────────────────────────────────────────────────

type CheckType = 'exists' | 'not_exists' | 'phase' | 'comment_contains' | 'tag_exists' | 'state';

interface CheckDef {
  name: string;
  type: CheckType;
  expected?: string;
  pattern?: string;
  description?: string;
}

interface ChecksFile {
  checks: CheckDef[];
}

interface CheckResult {
  name: string;
  passed: boolean;
  evidence: string;
}

interface CliResult {
  ok: boolean;
  stdout: string;
  stderr: string;
}

// ─── CLI Execution ────────────────────────────────────────────────────────────

function runTicketCli(ticketCli: string, provider: string, args: string[]): CliResult {
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', ticketCli, '--provider', provider, ...args],
    { encoding: 'utf8', timeout: 30_000, env: process.env }
  );
  return {
    ok: result.status === 0 && !result.error,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? result.error?.message ?? '').trim(),
  };
}

// ─── Output Parsing ───────────────────────────────────────────────────────────

// Backlog statuses map to orchestrate phases (case-insensitive match covers both)
const BACKLOG_STATUS_TO_PHASE: Record<string, string> = {
  coding: 'coding',
  review: 'review',
  testing: 'testing',
  done: 'done',
  merging: 'merging',
};

function extractPhase(showOutput: string): string | null {
  // Beads: "phase: review" or "phase=review" or "State: phase=coding"
  // Backlog plain: "Status: Review" or "Status:   In Progress"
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
  // Explicit closed/done markers
  if (/\bclosed\b/.test(lower)) return 'closed';
  // Backlog: status "Done" = closed
  if (/status[:\s]+done\b/i.test(showOutput)) return 'closed';
  if (/\bopen\b/.test(lower)) return 'open';
  // If we got structured show output (not an error), ticket is open unless explicitly closed
  if (showOutput.length > 0 && !/\b(?:error|not found|no such|failed)\b/i.test(showOutput)) return 'open';
  return null;
}

function extractTags(showOutput: string): string[] {
  // Look for labels/tags section: "Labels: tag1, tag2" or "Tags: tag1, tag2"
  const m = showOutput.match(/(?:labels?|tags?)[:\s]+(.+)/i);
  if (!m) return [];
  return m[1].split(/[,\s]+/).map(t => t.trim()).filter(Boolean);
}

// ─── Check Runners ────────────────────────────────────────────────────────────

function runCheck(check: CheckDef, ticketCli: string, provider: string, ticketId: string): CheckResult {
  const name = check.name;

  try {
    switch (check.type) {
      case 'exists': {
        const r = runTicketCli(ticketCli, provider, ['show', ticketId]);
        if (r.ok && r.stdout.length > 0) {
          return { name, passed: true, evidence: `Ticket ${ticketId} found via 'show' command` };
        }
        return { name, passed: false, evidence: r.stderr || `Ticket ${ticketId} not found (exit non-zero)` };
      }

      case 'not_exists': {
        const r = runTicketCli(ticketCli, provider, ['show', ticketId]);
        if (!r.ok) {
          return { name, passed: true, evidence: `Ticket ${ticketId} does not exist (exit non-zero as expected)` };
        }
        return { name, passed: false, evidence: `Ticket ${ticketId} exists but should not` };
      }

      case 'phase': {
        const expected = check.expected;
        if (!expected) return { name, passed: false, evidence: "Check definition missing 'expected' field" };
        const r = runTicketCli(ticketCli, provider, ['show', ticketId]);
        if (!r.ok) return { name, passed: false, evidence: r.stderr || 'show command failed' };
        const phase = extractPhase(r.stdout);
        if (phase === expected.toLowerCase()) {
          return { name, passed: true, evidence: `Phase matches '${expected}'` };
        }
        return { name, passed: false, evidence: `Expected phase '${expected}', got '${phase ?? 'unknown'}'` };
      }

      case 'comment_contains': {
        const pattern = check.pattern;
        if (!pattern) return { name, passed: false, evidence: "Check definition missing 'pattern' field" };
        const r = runTicketCli(ticketCli, provider, ['comments', ticketId, '--json']);
        if (!r.ok) return { name, passed: false, evidence: r.stderr || 'comments command failed' };
        try {
          const comments = JSON.parse(r.stdout) as { author?: string; text?: string }[];
          const match = comments.find(c => (c.text ?? '').toLowerCase().includes(pattern.toLowerCase()));
          if (match) {
            return { name, passed: true, evidence: `Found comment containing '${pattern}'` };
          }
          return { name, passed: false, evidence: `No comment found containing '${pattern}' (${comments.length} comments checked)` };
        } catch {
          // Fallback: search plain text output
          if (r.stdout.toLowerCase().includes(pattern.toLowerCase())) {
            return { name, passed: true, evidence: `Found '${pattern}' in comments output (plain text fallback)` };
          }
          return { name, passed: false, evidence: `Could not parse comments JSON; pattern '${pattern}' not found in raw output` };
        }
      }

      case 'tag_exists': {
        const pattern = check.pattern;
        if (!pattern) return { name, passed: false, evidence: "Check definition missing 'pattern' field" };
        const r = runTicketCli(ticketCli, provider, ['show', ticketId]);
        if (!r.ok) return { name, passed: false, evidence: r.stderr || 'show command failed' };
        const tags = extractTags(r.stdout);
        if (tags.some(t => t.toLowerCase() === pattern.toLowerCase())) {
          return { name, passed: true, evidence: `Tag '${pattern}' found in ticket labels` };
        }
        // Fallback: search comments for the tag pattern (some providers store tags as comments)
        const cr = runTicketCli(ticketCli, provider, ['comments', ticketId, '--json']);
        if (cr.ok) {
          try {
            const comments = JSON.parse(cr.stdout) as { text?: string }[];
            const match = comments.find(c => (c.text ?? '').toLowerCase().includes(pattern.toLowerCase()));
            if (match) {
              return { name, passed: true, evidence: `Tag '${pattern}' found in comments (tag fallback)` };
            }
          } catch {
            if (cr.stdout.toLowerCase().includes(pattern.toLowerCase())) {
              return { name, passed: true, evidence: `Tag '${pattern}' found in comments output (plain text fallback)` };
            }
          }
        }
        const foundTags = tags.length > 0 ? tags.join(', ') : 'none';
        return { name, passed: false, evidence: `Tag '${pattern}' not found. Tags present: ${foundTags}` };
      }

      case 'state': {
        const expected = check.expected;
        if (!expected) return { name, passed: false, evidence: "Check definition missing 'expected' field" };
        const r = runTicketCli(ticketCli, provider, ['show', ticketId]);
        // not_exists case: if expected is 'closed' and show fails, ticket may be purged
        if (!r.ok && expected === 'closed') {
          return { name, passed: true, evidence: `Ticket ${ticketId} not found (treated as closed)` };
        }
        if (!r.ok) return { name, passed: false, evidence: r.stderr || 'show command failed' };
        const state = extractState(r.stdout);
        if (state === expected.toLowerCase()) {
          return { name, passed: true, evidence: `Ticket state is '${expected}'` };
        }
        return { name, passed: false, evidence: `Expected state '${expected}', got '${state ?? 'unknown'}'` };
      }

      default: {
        const _exhaustive: never = check.type;
        return { name, passed: false, evidence: `Unknown check type '${_exhaustive}'` };
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { name, passed: false, evidence: `Check threw an error: ${msg}` };
  }
}

// ─── CLI Argument Parsing ─────────────────────────────────────────────────────

const HELP_TEXT = `Usage: check-ticket-state.ts --provider <provider> --ticket <id> --checks <checks.json>
       check-ticket-state.ts --help

Verifies ticket system state after an eval run.
Output: JSON to stdout with per-check pass/fail results.

Options:
  --provider <provider>   Ticket system provider (beads or backlog)
  --ticket <id>           Ticket ID to check
  --checks <checks.json>  Path to checks definition file
  --base-dir <path>       Base directory of the orchestrate skill (default: resolved from script location)
  --help                  Show this help`;

function parseArgs(argv: string[]): { provider: string; ticket: string; checks: string; baseDir?: string } | null {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  const get = (flag: string): string | undefined => {
    const idx = argv.indexOf(flag);
    return idx >= 0 ? argv[idx + 1] : undefined;
  };

  const provider = get('--provider');
  const ticket = get('--ticket');
  const checks = get('--checks');
  const baseDir = get('--base-dir');

  if (!provider || !ticket || !checks) {
    console.error('Error: --provider, --ticket, and --checks are required\n');
    console.error(HELP_TEXT);
    process.exit(1);
  }

  return { provider, ticket, checks, baseDir };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const args = parseArgs(process.argv.slice(2));
if (!args) process.exit(1);

const ticketCli = args.baseDir
  ? resolve(args.baseDir, 'scripts/ticket-system.ts')
  : resolve(__dirname, '../../scripts/ticket-system.ts');

let checksFile: ChecksFile;
try {
  checksFile = JSON.parse(readFileSync(args.checks, 'utf8')) as ChecksFile;
} catch (err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Error reading checks file '${args.checks}': ${msg}`);
  process.exit(1);
}

// Run all checks independently
const results: CheckResult[] = checksFile.checks.map(check =>
  runCheck(check, ticketCli, args.provider, args.ticket)
);

const passed = results.filter(r => r.passed).length;
const total = results.length;

const output = {
  ticket_id: args.ticket,
  provider: args.provider,
  checks: results,
  summary: {
    passed,
    failed: total - passed,
    total,
    pass_rate: total > 0 ? Math.round((passed / total) * 100) / 100 : 0,
  },
};

console.log(JSON.stringify(output, null, 2));
process.exit(passed === total ? 0 : 1);
