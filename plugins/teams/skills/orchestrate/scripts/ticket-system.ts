#!/usr/bin/env -S node --experimental-strip-types
// ticket-system.ts — Provider-agnostic ticket system CLI for orchestrate
// Run: ./ticket-system.ts --provider beads|backlog <command> [args]

const { spawnSync } = require('node:child_process');
const { parseArgs: nodeParseArgs } = require('node:util');
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

// ─── Types ───────────────────────────────────────────────────────────────────

type Phase = 'coding' | 'review' | 'testing' | 'done' | 'merging';
type ProviderName = 'beads' | 'backlog';

interface CreateArgs {
  title: string;
  type: string;
  priority: string;
  parent?: string;
  externalRef?: string;
  description?: string;
}

interface TodoItem {
  text: string;
  done: boolean;
  author: string;
  created: string;
}

// ─── TODO Helpers ────────────────────────────────────────────────────────────

function parseTodos(notes: string): TodoItem[] {
  const items: TodoItem[] = [];
  const pattern = /^- \[([ x])\] (.+?) — @(\S+)(?: \((\d{4}-\d{2}-\d{2})\))?$/gm;
  let match;
  while ((match = pattern.exec(notes)) !== null) {
    items.push({
      done: match[1] === 'x',
      text: match[2],
      author: match[3],
      created: match[4] ?? 'unknown',
    });
  }
  return items;
}

function renderTodos(items: TodoItem[]): string {
  if (!items.length) return '';
  return items
    .map(t => `- [${t.done ? 'x' : ' '}] ${t.text} — @${t.author} (${t.created})`)
    .join('\n');
}

interface ExecResult {
  ok: boolean;
  stdout: string;
  stderr: string;
}

// ─── Exec Helper ─────────────────────────────────────────────────────────────

function exec(cmd: string, args: string[]): ExecResult {
  const result = spawnSync(cmd, args, {
    encoding: 'utf8',
    timeout: 30_000,
    env: process.env,
  });
  return {
    ok: result.status === 0,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
  };
}

// ─── Provider Interface ──────────────────────────────────────────────────────

interface TicketProvider {
  readonly name: ProviderName;

  precheck(): ExecResult;
  capabilities(): string;
  create(args: CreateArgs): ExecResult;
  close(id: string, reason: string): ExecResult;
  comment(id: string, message: string, author: string): ExecResult;
  setState(id: string, phase: Phase, reason: string): ExecResult;
  show(id: string): ExecResult;
  list(limit: number): ExecResult;
  ready(limit: number): ExecResult;
  blocked(): ExecResult;
  addDep(childId: string, dependsOnId: string): ExecResult;
  claim(id: string): ExecResult;
  notes(id: string, content: string, rewrite: boolean): ExecResult;
  readNotes(id: string): ExecResult;
  depTree(epicId: string): ExecResult;
  tag(id: string, tag: string, remove: boolean): ExecResult;
  comments(id: string, json: boolean): ExecResult;
}

// ─── Beads Provider ──────────────────────────────────────────────────────────

class BeadsProvider implements TicketProvider {
  readonly name: ProviderName = 'beads';

  private static STATUS_ICON: Record<string, string> = {
    open: '○', in_progress: '◐', blocked: '●', closed: '✓', deferred: '❄',
  };

  private run(args: string[]): ExecResult {
    return exec('bd', args);
  }

  private formatLine(t: Record<string, unknown>): string {
    const icon = BeadsProvider.STATUS_ICON[t['status'] as string] ?? '?';
    const type = t['issue_type'] !== 'task' ? `[${t['issue_type']}] ` : '';
    const ref = t['external_ref'] ? ` (${t['external_ref']})` : '';
    return `${icon} ${t['id']} P${t['priority']} ${type}${t['title']}${ref}`;
  }

  private formatList(json: string, limit?: number): string {
    const tickets = JSON.parse(json) as Record<string, unknown>[];
    if (!tickets.length) return 'No issues found.';

    const roots: Record<string, unknown>[] = [];
    const childrenOf = new Map<string, Record<string, unknown>[]>();

    for (const t of tickets) {
      const parent = t['parent'] as string | undefined;
      if (parent) {
        if (!childrenOf.has(parent)) childrenOf.set(parent, []);
        childrenOf.get(parent)!.push(t);
      } else {
        roots.push(t);
      }
    }

    const lines: string[] = [];
    for (const root of roots) {
      lines.push(this.formatLine(root));
      const children = childrenOf.get(root['id'] as string);
      if (children) {
        for (let i = 0; i < children.length; i++) {
          const prefix = i < children.length - 1 ? '├── ' : '└── ';
          lines.push(prefix + this.formatLine(children[i]));
        }
      }
    }

    const counts = new Map<string, number>();
    for (const t of tickets) {
      const s = t['status'] as string;
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const breakdown = [...counts.entries()].map(([s, n]) => `${n} ${s}`).join(', ');
    lines.push('─'.repeat(80));
    lines.push(`Total: ${tickets.length} issues (${breakdown})`);
    if (limit && tickets.length >= limit) {
      lines.push(`Showing ${limit} of ${limit}+ issues. Use --limit to show more.`);
    }

    return lines.join('\n');
  }

  private formatBlocked(json: string): string {
    const tickets = JSON.parse(json) as Record<string, unknown>[];
    if (!tickets.length) return 'No blocked issues.';

    const lines: string[] = [`🚫 Blocked issues (${tickets.length}):`, ''];
    for (const t of tickets) {
      const type = t['issue_type'] !== 'task' ? `[${t['issue_type']}] ` : '';
      const ref = t['external_ref'] ? ` (${t['external_ref']})` : '';
      lines.push(`[P${t['priority']}] ${t['id']}: ${type}${t['title']}${ref}`);
      const blockedBy = t['blocked_by'] as string[] | undefined;
      if (blockedBy && blockedBy.length) {
        lines.push(`  Blocked by ${blockedBy.length} open dependencies: [${blockedBy.join(' ')}]`);
      }
      lines.push('');
    }

    return lines.join('\n').trim();
  }

  precheck(): ExecResult {
    const test1 = this.run(['dolt', 'test']);
    if (test1.ok) return { ok: true, stdout: 'ready', stderr: '' };

    this.run(['dolt', 'stop']);
    this.run(['dolt', 'start']);

    const test2 = this.run(['dolt', 'test']);
    if (test2.ok) return { ok: true, stdout: 'ready (restarted dolt)', stderr: '' };

    return {
      ok: false,
      stdout: '',
      stderr: [
        'Dolt server is not responding after restart attempt.',
        'Diagnostics:',
        '  bd dolt show     — check connection config',
        '  which dolt       — verify dolt is installed',
        '  bd dolt killall  — clean up orphan processes',
        '  bd dolt status   — check PID, port, logs',
      ].join('\n'),
    };
  }

  capabilities(): string {
    return [
      'separateNotes: true',
      'depTree: true',
      'tags: true',
      'commentsChannel: immutable',
    ].join('\n');
  }

  create(args: CreateArgs): ExecResult {
    const cmdArgs = ['create', args.title, '-t', args.type, '-p', args.priority];
    if (args.parent) cmdArgs.push('--parent', args.parent);
    if (args.externalRef) cmdArgs.push('--external-ref', args.externalRef);
    if (args.description) cmdArgs.push('-d', args.description);
    return this.run(cmdArgs);
  }

  close(id: string, reason: string): ExecResult {
    return this.run(['close', id, '--reason', reason]);
  }

  comment(id: string, message: string, author: string): ExecResult {
    return this.run(['comments', 'add', id, message, '--author', author]);
  }

  setState(id: string, phase: Phase, reason: string): ExecResult {
    return this.run(['set-state', id, `phase=${phase}`, '--reason', reason]);
  }

  show(id: string): ExecResult {
    return this.run(['show', id]);
  }

  list(limit: number): ExecResult {
    const result = this.run(['list', '--json', '-n', String(limit)]);
    if (!result.ok) return result;
    return { ok: true, stdout: this.formatList(result.stdout, limit), stderr: '' };
  }

  ready(limit: number): ExecResult {
    const result = this.run(['ready', '--json', '-n', String(limit)]);
    if (!result.ok) return result;
    return { ok: true, stdout: this.formatList(result.stdout, limit), stderr: '' };
  }

  blocked(): ExecResult {
    const result = this.run(['blocked', '--json']);
    if (!result.ok) return result;
    return { ok: true, stdout: this.formatBlocked(result.stdout), stderr: '' };
  }

  addDep(childId: string, dependsOnId: string): ExecResult {
    return this.run(['dep', 'add', childId, dependsOnId]);
  }

  claim(id: string): ExecResult {
    return this.run(['update', id, '--claim']);
  }

  notes(id: string, content: string, rewrite: boolean): ExecResult {
    const flag = rewrite ? '--notes' : '--append-notes';
    return this.run(['update', id, flag, content]);
  }

  readNotes(id: string): ExecResult {
    const result = this.run(['show', id, '--json']);
    if (!result.ok) return result;
    try {
      const data = JSON.parse(result.stdout);
      const issue = Array.isArray(data) ? data[0] : data;
      const notes = (issue?.['notes'] ?? '') as string;
      return { ok: true, stdout: notes, stderr: '' };
    } catch {
      return { ok: true, stdout: '', stderr: '' };
    }
  }

  depTree(epicId: string): ExecResult {
    return this.run(['dep', 'tree', epicId]);
  }

  tag(id: string, tag: string, remove: boolean): ExecResult {
    const action = remove ? 'remove' : 'add';
    return this.run(['label', action, id, tag]);
  }

  comments(id: string, json: boolean): ExecResult {
    if (!json) {
      return this.run(['comments', id]);
    }
    const result = this.run(['comments', id, '--json']);
    if (!result.ok) return result;
    try {
      const raw = JSON.parse(result.stdout) as Record<string, unknown>[];
      const normalized = raw.map(c => ({
        author: c['author'] ?? c['user'] ?? 'unknown',
        text: c['body'] ?? c['text'] ?? c['message'] ?? '',
        created_at: c['created_at'] ?? c['timestamp'] ?? c['date'] ?? null,
      }));
      return { ok: true, stdout: JSON.stringify(normalized, null, 2), stderr: '' };
    } catch {
      return { ok: true, stdout: result.stdout, stderr: '' };
    }
  }

}

// ─── Backlog Provider ────────────────────────────────────────────────────────

class BacklogProvider implements TicketProvider {
  readonly name: ProviderName = 'backlog';

  private static PRIORITY_OUT: Record<string, string> = {
    '0': 'high', '1': 'high', '2': 'medium', '3': 'low', '4': 'low',
  };

  private static PRIORITY_IN: Record<string, number> = {
    'high': 1, 'medium': 2, 'low': 3,
  };

  private static PHASE_TO_STATUS: Record<Phase, string> = {
    coding: 'Coding', review: 'Review',
    testing: 'Testing', done: 'Done', merging: 'Merging',
  };

  private run(args: string[]): ExecResult {
    return exec('backlog', args);
  }

  private static REQUIRED_STATUSES = '["To Do", "Coding", "Review", "Testing", "Merging", "Done"]';

  precheck(): ExecResult {
    const version = this.run(['--version']);
    if (!version.ok) {
      return { ok: false, stdout: '', stderr: 'backlog CLI is not installed or not in PATH. Install: npm i -g backlog.md' };
    }

    const git = exec('git', ['rev-parse', '--git-dir']);
    if (!git.ok) {
      return { ok: false, stdout: '', stderr: 'Not inside a git repository. backlog requires a git repo.' };
    }

    const gitRoot = exec('git', ['rev-parse', '--show-toplevel']);
    if (gitRoot.ok) {
      const configPath = join(gitRoot.stdout, '.backlog', 'config.yml');
      if (existsSync(configPath)) {
        let config = readFileSync(configPath, 'utf8') as string;
        const statusesLine = `statuses: ${BacklogProvider.REQUIRED_STATUSES}`;
        const defaultLine = 'default_status: "To Do"';
        let changed = false;

        if (!config.includes(BacklogProvider.REQUIRED_STATUSES)) {
          config = config.replace(/^statuses:.*$/m, statusesLine);
          if (!config.includes('statuses:')) config += `\n${statusesLine}`;
          changed = true;
        }
        if (!config.includes('default_status:')) {
          config += `\n${defaultLine}`;
          changed = true;
        }
        if (changed) writeFileSync(configPath, config, 'utf8');
      }
    }

    return { ok: true, stdout: `ready (${version.stdout})`, stderr: '' };
  }

  capabilities(): string {
    return [
      'separateNotes: true',
      'depTree: true  (via sequence list)',
      'tags: true  (labels)',
      'commentsChannel: immutable',
    ].join('\n');
  }

  create(args: CreateArgs): ExecResult {
    const priority = BacklogProvider.PRIORITY_OUT[args.priority] ?? 'medium';
    const cmdArgs = ['task', 'create', args.title, '--priority', priority, '--plain'];
    if (args.description) cmdArgs.push('-d', args.description);
    if (args.parent) cmdArgs.push('-p', args.parent);
    if (args.externalRef) cmdArgs.push('--ref', args.externalRef);
    return this.run(cmdArgs);
  }

  close(id: string, reason: string): ExecResult {
    return this.run(['task', 'edit', id, '--comment', reason, '--comment-author', 'orchestrator', '-s', 'Done']);
  }

  comment(id: string, message: string, author: string): ExecResult {
    return this.run(['task', 'edit', id, '--comment', message, '--comment-author', author]);
  }

  setState(id: string, phase: Phase, reason: string): ExecResult {
    const status = BacklogProvider.PHASE_TO_STATUS[phase];
    return this.run(['task', 'edit', id, '-s', status, '--comment', `[Phase: ${phase}] ${reason}`, '--comment-author', 'orchestrator']);
  }

  show(id: string): ExecResult {
    return this.run(['task', 'view', id, '--plain']);
  }

  list(limit: number): ExecResult {
    return this.run(['task', 'list', '--plain', '--limit', String(limit)]);
  }

  ready(limit: number): ExecResult {
    return this.run(['task', 'list', '--plain', '--limit', String(limit), '--status', 'To Do']);
  }

  blocked(): ExecResult {
    return this.run(['sequence', 'list', '--plain']);
  }

  addDep(childId: string, dependsOnId: string): ExecResult {
    return this.run(['task', 'edit', childId, '--dep', dependsOnId]);
  }

  claim(id: string): ExecResult {
    return this.run(['task', 'edit', id, '-s', 'Coding']);
  }

  notes(id: string, content: string, rewrite: boolean): ExecResult {
    const flag = rewrite ? '--notes' : '--append-notes';
    return this.run(['task', 'edit', id, flag, content]);
  }

  readNotes(id: string): ExecResult {
    const result = this.run(['task', 'view', id, '--plain']);
    if (!result.ok) return result;
    const text = result.stdout;
    const notesIdx = text.indexOf('\nNotes:\n');
    if (notesIdx < 0) return { ok: true, stdout: '', stderr: '' };
    const afterHeader = text.slice(notesIdx + '\nNotes:\n'.length);
    const nextSectionIdx = afterHeader.search(/^\n[A-Z][a-z]+.*:\n/m);
    const notes = nextSectionIdx >= 0 ? afterHeader.slice(0, nextSectionIdx) : afterHeader;
    return { ok: true, stdout: notes.trim(), stderr: '' };
  }

  depTree(_epicId: string): ExecResult {
    return this.run(['sequence', 'list', '--plain']);
  }

  tag(id: string, tag: string, remove: boolean): ExecResult {
    const flag = remove ? '--remove-label' : '--add-label';
    return this.run(['task', 'edit', id, flag, tag]);
  }

  comments(id: string, json: boolean): ExecResult {
    const result = this.run(['task', 'view', id, '--plain']);
    if (!result.ok) return result;

    // Plain text format after "Comments:\n------\n":
    //   #1 - author - 2026-07-10 04:35
    //   comment text
    //
    //   #2 - author - 2026-07-10 04:36
    //   comment text
    const text = result.stdout;
    const commentBlocks: { author: string; text: string; created_at: string | null }[] = [];

    const headerIdx = text.indexOf('\nComments:\n');
    if (headerIdx >= 0) {
      const afterHeader = text.slice(headerIdx + '\nComments:\n'.length);
      const dashEnd = afterHeader.indexOf('\n');
      const commentSection = afterHeader.slice(dashEnd + 1);
      const entryPattern = /^#\d+\s+-\s+(\S+)\s+-\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s*\n([\s\S]*?)(?=^#\d+\s+-|\s*$)/gm;
      let match;
      while ((match = entryPattern.exec(commentSection)) !== null) {
        const [, author, ts, body] = match;
        const isoTs = `${ts.replace(' ', 'T')}:00.000Z`;
        const trimmedBody = body.trim();
        if (trimmedBody) {
          commentBlocks.push({ author, text: trimmedBody, created_at: isoTs });
        }
      }
    }

    if (!json) {
      if (!commentBlocks.length) return { ok: true, stdout: 'No comments found.', stderr: '' };
      const lines = commentBlocks.map(c => {
        const ts = c.created_at ? c.created_at.replace('T', ' ').replace('.000Z', '') : '';
        return `## [${c.author}] ${ts}\n${c.text}`;
      });
      return { ok: true, stdout: lines.join('\n---\n'), stderr: '' };
    }

    return { ok: true, stdout: JSON.stringify(commentBlocks, null, 2), stderr: '' };
  }
}

// ─── CLI Dispatcher ──────────────────────────────────────────────────────────

const VALID_PHASES: Phase[] = ['coding', 'review', 'testing', 'done', 'merging'];

const HELP_TEXT = `Usage: ticket-system.ts --provider <beads|backlog> <command> [args] [--flags]

Commands:
  precheck                              Test provider readiness
  capabilities                          Print provider capability flags
  create <title> --type --priority --description  Create ticket
  close <id> --reason <text>            Close ticket
  comment <id> <msg> --author <role>    Add comment
  comments <id> [--json]                List comments (plain text or JSON array)
  set-state <id> --phase --reason       Transition phase
  show <id>                             Show ticket details
  list [--limit N]                      List tickets (default: 50)
  ready [--limit N]                     List unblocked tickets (default: 20)
  blocked                               List blocked tickets with deps
  add-dep <child> <depends-on>          Add dependency
  claim <id>                            Assign to current agent
  notes <id> <content> [--rewrite]      Update notes
  dep-tree <epic-id>                    Show dependency tree
  tag <id> <tag> [--remove]             Add/remove label
  todos add <id> <text> --author <role> Add a TODO item
  todos done <id> <N>                   Mark TODO #N as done
  todos list <id>                       List TODOs for ticket

Options:
  --provider <beads|backlog>  Provider (or TICKET_PROVIDER env var)
  --limit N                   Max items for list/ready
  --json                      Output normalized JSON (for comments)
  --help                      Show this help`;

function parseCliArgs(argv: string[]): { provider?: string; command?: string; positional: string[]; flags: Record<string, string>; help: boolean } {
  const { values, positionals } = nodeParseArgs({
    args: argv,
    options: {
      provider: { type: 'string' },
      help: { type: 'boolean', default: false },
      limit: { type: 'string' },
      type: { type: 'string' },
      priority: { type: 'string' },
      parent: { type: 'string' },
      'external-ref': { type: 'string' },
      description: { type: 'string' },
      reason: { type: 'string' },
      author: { type: 'string' },
      phase: { type: 'string' },
      json: { type: 'boolean', default: false },
      rewrite: { type: 'boolean', default: false },
      remove: { type: 'boolean', default: false },
    },
    allowPositionals: true,
    strict: true,
  });

  const flags: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    if (k === 'help' || k === 'provider') continue;
    if (typeof v === 'string') flags[k] = v;
    if (typeof v === 'boolean' && v) flags[k] = 'true';
  }

  return {
    provider: (values as Record<string, unknown>)['provider'] as string ?? process.env['TICKET_PROVIDER'],
    command: positionals[0],
    positional: positionals.slice(1),
    flags,
    help: !!(values as Record<string, unknown>)['help'],
  };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function dispatch(provider: TicketProvider, command: string, positional: string[], flags: Record<string, string>): ExecResult | string {
  switch (command) {
    case 'precheck':
      return provider.precheck();

    case 'capabilities':
      return provider.capabilities();

    case 'create': {
      const title = positional[0];
      if (!title) fail('create requires: <title> --type <type> --priority <priority> --description <text>');
      if (!flags['type']) fail('create requires --type');
      if (!flags['priority']) fail('create requires --priority');
      if (!flags['description']) fail('create requires --description');
      return provider.create({
        title,
        type: flags['type'],
        priority: flags['priority'],
        parent: flags['parent'],
        externalRef: flags['external-ref'],
        description: flags['description'],
      });
    }

    case 'close': {
      const id = positional[0];
      if (!id) fail('close requires: <id> --reason <text>');
      if (!flags['reason']) fail('close requires --reason');
      return provider.close(id, flags['reason']);
    }

    case 'comment': {
      const id = positional[0];
      const message = positional[1];
      if (!id || !message) fail('comment requires: <id> <message> --author <role>');
      if (!flags['author']) fail('comment requires --author');
      return provider.comment(id, message, flags['author']);
    }

    case 'set-state': {
      const id = positional[0];
      if (!id) fail('set-state requires: <id> --phase <phase> --reason <text>');
      if (!flags['phase']) fail('set-state requires --phase');
      if (!flags['reason']) fail('set-state requires --reason');
      const phase = flags['phase'] as Phase;
      if (!VALID_PHASES.includes(phase)) {
        fail(`Invalid phase '${phase}'. Valid: ${VALID_PHASES.join(', ')}`);
      }
      return provider.setState(id, phase, flags['reason']);
    }

    case 'show': {
      const id = positional[0];
      if (!id) fail('show requires: <id>');
      return provider.show(id);
    }

    case 'comments': {
      const id = positional[0];
      if (!id) fail('comments requires: <id>');
      return provider.comments(id, flags['json'] === 'true');
    }

    case 'list':
      return provider.list(parseInt(flags['limit'] ?? '50', 10));

    case 'ready':
      return provider.ready(parseInt(flags['limit'] ?? '20', 10));

    case 'blocked':
      return provider.blocked();

    case 'add-dep': {
      const childId = positional[0];
      const dependsOnId = positional[1];
      if (!childId || !dependsOnId) fail('add-dep requires: <child-id> <depends-on-id>');
      return provider.addDep(childId, dependsOnId);
    }

    case 'claim': {
      const id = positional[0];
      if (!id) fail('claim requires: <id>');
      return provider.claim(id);
    }

    case 'notes': {
      const id = positional[0];
      const content = positional[1];
      if (!id || !content) fail('notes requires: <id> <content>');
      return provider.notes(id, content, flags['rewrite'] === 'true');
    }

    case 'dep-tree': {
      const epicId = positional[0];
      if (!epicId) fail('dep-tree requires: <epic-id>');
      return provider.depTree(epicId);
    }

    case 'tag': {
      const id = positional[0];
      const tagName = positional[1];
      if (!id || !tagName) fail('tag requires: <id> <tag>');
      return provider.tag(id, tagName, flags['remove'] === 'true');
    }

    case 'todos': {
      const sub = positional[0];
      const id = positional[1];
      if (!sub || !id) fail('todos requires: <add|done|list> <ticket-id> [args]');

      const notesResult = provider.readNotes(id);
      if (!notesResult.ok) return notesResult;
      const items = parseTodos(notesResult.stdout);

      switch (sub) {
        case 'add': {
          const text = positional[2];
          if (!text) fail('todos add requires: <id> <text> --author <role>');
          if (!flags['author']) fail('todos add requires --author');
          const created = new Date().toISOString().slice(0, 10);
          items.push({ text, done: false, author: flags['author'], created });
          const rendered = renderTodos(items);
          return provider.notes(id, rendered, true);
        }
        case 'done': {
          const n = parseInt(positional[2], 10);
          if (isNaN(n) || n < 1 || n > items.length) {
            fail(`Invalid TODO index ${positional[2] ?? '(missing)'}. Range: 1-${items.length || 0}`);
          }
          if (items[n - 1].done) {
            return { ok: true, stdout: `TODO #${n} already done.`, stderr: '' };
          }
          items[n - 1].done = true;
          const rendered = renderTodos(items);
          return provider.notes(id, rendered, true);
        }
        case 'list': {
          if (!items.length) return { ok: true, stdout: 'No TODOs.', stderr: '' };
          const lines = items.map((t, i) =>
            `${i + 1}. [${t.done ? 'x' : ' '}] ${t.text} — @${t.author} (${t.created})`
          );
          const open = items.filter(t => !t.done).length;
          lines.push(`\n${open} open, ${items.length - open} done`);
          return { ok: true, stdout: lines.join('\n'), stderr: '' };
        }
        default:
          fail(`Unknown todos subcommand '${sub}'. Valid: add, done, list`);
      }
    }

    default:
      fail(`Unknown command '${command}'. Valid: precheck, capabilities, create, close, comment, comments, set-state, show, list, ready, blocked, add-dep, claim, notes, dep-tree, tag, todos`);
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

const parsed = parseCliArgs(process.argv.slice(2));

if (parsed.help || !parsed.command) {
  console.log(HELP_TEXT);
  process.exit(0);
}

if (!parsed.provider) {
  fail('No provider specified. Use --provider beads|backlog or set TICKET_PROVIDER env var.');
}

if (parsed.provider !== 'beads' && parsed.provider !== 'backlog') {
  fail(`Unknown provider '${parsed.provider}'. Valid: beads, backlog`);
}

const providers: Record<ProviderName, () => TicketProvider> = {
  beads: () => new BeadsProvider(),
  backlog: () => new BacklogProvider(),
};

const provider: TicketProvider = providers[parsed.provider as ProviderName]();

const result = dispatch(provider, parsed.command, parsed.positional, parsed.flags);

if (typeof result === 'string') {
  console.log(result);
  process.exit(0);
} else {
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  process.exit(result.ok ? 0 : 1);
}
