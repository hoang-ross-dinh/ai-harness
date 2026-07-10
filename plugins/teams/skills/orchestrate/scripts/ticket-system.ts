#!/usr/bin/env -S node --experimental-strip-types
// ticket-system.ts — Provider-agnostic ticket system CLI for orchestrate-v10
// Run: ./ticket-system.ts --provider beads|beans|backlog <command> [args]

const { spawnSync } = require('node:child_process');
const { parseArgs: nodeParseArgs } = require('node:util');

// ─── Types ───────────────────────────────────────────────────────────────────

type Phase = 'coding' | 'review' | 'testing' | 'done' | 'merging';
type ProviderName = 'beads' | 'beans' | 'backlog';

interface CreateArgs {
  title: string;
  type: string;
  priority: string;
  parent?: string;
  externalRef?: string;
  description?: string;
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
  show(id: string, json?: boolean): ExecResult;
  list(limit: number): ExecResult;
  ready(limit: number): ExecResult;
  blocked(): ExecResult;
  addDep(childId: string, dependsOnId: string): ExecResult;
  claim(id: string): ExecResult;
  notes(id: string, content: string, rewrite: boolean): ExecResult;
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

  show(id: string, json?: boolean): ExecResult {
    if (!json) {
      return this.run(['show', id]);
    }
    const result = this.run(['show', id, '--json']);
    if (!result.ok) return result;
    try {
      const parsed = JSON.parse(result.stdout);
      const data = Array.isArray(parsed) ? parsed[0] : (parsed['data'] ? (Array.isArray(parsed['data']) ? parsed['data'][0] : parsed['data']) : parsed);
      const normalized = {
        id: data['id'] ?? null,
        title: data['title'] ?? null,
        status: data['status'] ?? null,
        phase: data['phase'] ?? null,
        priority: typeof data['priority'] === 'number' ? data['priority'] : parseInt(data['priority'] ?? '2', 10),
        type: data['issue_type'] ?? data['type'] ?? 'task',
        parent: data['parent'] ?? null,
        external_ref: data['external_ref'] ?? null,
        created_at: data['created_at'] ?? null,
        updated_at: data['updated_at'] ?? null,
        closed_at: data['closed_at'] ?? null,
        assignee: data['assignee'] ?? null,
        notes: data['notes'] ?? null,
        tags: data['tags'] ?? data['labels'] ?? [],
        blocked_by: data['blocked_by'] ?? [],
        blocking: data['blocking'] ?? [],
      };
      return { ok: true, stdout: JSON.stringify(normalized, null, 2), stderr: '' };
    } catch {
      return { ok: true, stdout: result.stdout, stderr: '' };
    }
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

// ─── Beans Provider (DEPRECATED — use backlog instead) ──────────────────────

const PHASE_TO_STATUS: Record<Phase, string> = {
  coding: 'in-progress',
  review: 'in-progress',
  testing: 'in-progress',
  done: 'completed',
  merging: 'in-progress',
};

class BeansProvider implements TicketProvider {
  readonly name: ProviderName = 'beans';

  private static PRIORITY_MAP: Record<string, string> = {
    '1': 'critical', '2': 'high', '3': 'normal', '4': 'low', '5': 'deferred',
  };

  private static PRIORITY_REVERSE: Record<string, number> = {
    'critical': 0, 'high': 1, 'normal': 2, 'low': 3, 'deferred': 4,
  };

  private run(args: string[]): ExecResult {
    return exec('beans', args);
  }

  private timestamp(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  precheck(): ExecResult {
    console.error('Warning: beans provider is deprecated. Consider switching to backlog (npm i -g backlog.md).');
    const version = this.run(['version']);
    if (!version.ok) {
      return { ok: false, stdout: '', stderr: 'beans CLI is not installed or not in PATH.' };
    }

    const git = exec('git', ['rev-parse', '--git-dir']);
    if (!git.ok) {
      return { ok: false, stdout: '', stderr: 'Not inside a git repository. beans requires a git repo.' };
    }

    return { ok: true, stdout: `ready (deprecated — ${version.stdout})`, stderr: '' };
  }

  capabilities(): string {
    return [
      'separateNotes: false  (fallback: comment with "QA Test Plan" header)',
      'depTree: false  (fallback: use ready + blocked)',
      'tags: false  (fallback: embed in comment entries)',
      'commentsChannel: emulated',
    ].join('\n');
  }

  create(args: CreateArgs): ExecResult {
    const parts: string[] = [];
    if (args.externalRef) parts.push(`Jira: ${args.externalRef}`);
    if (args.description) parts.push(args.description);
    const beansPriority = BeansProvider.PRIORITY_MAP[args.priority] ?? args.priority;
    const cmdArgs = ['create', args.title, '-t', args.type, '-p', beansPriority];
    if (parts.length) cmdArgs.push('-d', parts.join('\n\n'));
    cmdArgs.push('-s', 'todo');
    if (args.parent) cmdArgs.push('--parent', args.parent);
    return this.run(cmdArgs);
  }

  close(id: string, reason: string): ExecResult {
    return this.run(['update', id, '-s', 'completed', '--body-append', `## Closed\n${reason}`]);
  }

  comment(id: string, message: string, author: string): ExecResult {
    const header = `## [${author}] ${this.timestamp()}`;
    return this.run(['update', id, '--body-append', `${header}\n${message}`]);
  }

  setState(id: string, phase: Phase, reason: string): ExecResult {
    const status = PHASE_TO_STATUS[phase];
    return this.run(['update', id, '-s', status, '--body-append', `## [Phase: ${phase}] ${reason}`]);
  }

  show(id: string, json?: boolean): ExecResult {
    if (!json) {
      return this.run(['show', id]);
    }
    const result = this.run(['show', id, '--json']);
    if (!result.ok) return result;
    try {
      const data = JSON.parse(result.stdout) as Record<string, unknown>;
      const body = (data['body'] ?? '') as string;
      const lastPhaseMatch = body.match(/## \[Phase: (\w+)\]/g);
      const phase = lastPhaseMatch
        ? lastPhaseMatch[lastPhaseMatch.length - 1].match(/## \[Phase: (\w+)\]/)![1]
        : null;
      const notesMatch = body.match(/## \[qa\] QA Test Plan\n([\s\S]*?)(?=\n## \[|$)/);
      const normalized = {
        id: data['id'] ?? null,
        title: data['title'] ?? null,
        status: data['status'] ?? null,
        phase,
        priority: BeansProvider.PRIORITY_REVERSE[data['priority'] as string] ?? 2,
        type: data['type'] ?? 'task',
        parent: data['parent'] ?? null,
        external_ref: null,
        created_at: data['created'] ?? null,
        updated_at: data['updated'] ?? null,
        closed_at: null,
        assignee: null,
        notes: notesMatch ? notesMatch[1].trim() : null,
        tags: [],
        blocked_by: data['blocked_by'] ?? [],
        blocking: data['blocking'] ?? [],
      };
      return { ok: true, stdout: JSON.stringify(normalized, null, 2), stderr: '' };
    } catch {
      return { ok: true, stdout: result.stdout, stderr: '' };
    }
  }

  private paginate(result: ExecResult, limit: number): ExecResult {
    if (!result.ok || !result.stdout) return result;
    const lines = result.stdout.split('\n');
    const headerLines = 2;
    const dataLines = lines.slice(headerLines);
    if (dataLines.length <= limit) return result;
    const truncated = [...lines.slice(0, headerLines), ...dataLines.slice(0, limit)];
    truncated.push(`Showing ${limit} of ${dataLines.length} issues. Use --limit to show more.`);
    return { ok: true, stdout: truncated.join('\n'), stderr: '' };
  }

  list(limit: number): ExecResult {
    return this.paginate(this.run(['list']), limit);
  }

  ready(limit: number): ExecResult {
    return this.paginate(this.run(['list', '--ready']), limit);
  }

  blocked(): ExecResult {
    return this.run(['list', '--is-blocked']);
  }

  addDep(childId: string, dependsOnId: string): ExecResult {
    return this.run(['update', childId, '--blocked-by', dependsOnId]);
  }

  claim(id: string): ExecResult {
    return this.run(['update', id, '-s', 'in-progress']);
  }

  notes(_id: string, _content: string, _rewrite: boolean): ExecResult {
    return { ok: false, stdout: '', stderr: "notes not supported by beans. Fallback: use comment with a '## QA Test Plan' header." };
  }

  depTree(_epicId: string): ExecResult {
    return { ok: false, stdout: '', stderr: 'dep-tree not supported by beans. Fallback: use ready and blocked.' };
  }

  tag(_id: string, _tag: string, _remove: boolean): ExecResult {
    return { ok: false, stdout: '', stderr: 'tag not supported by beans. Fallback: embed tag info in comment entries.' };
  }

  private parseBodyComments(body: string): { author: string; text: string; created_at: string | null }[] {
    const comments: { author: string; text: string; created_at: string | null }[] = [];
    const pattern = /## \[(\w[\w-]*)\]\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\n([\s\S]*?)(?=\n## \[|$)/g;
    let match;
    while ((match = pattern.exec(body)) !== null) {
      const [, role, ts, text] = match;
      const isoTs = ts ? `${ts.replace(' ', 'T')}:00.000Z` : null;
      comments.push({ author: role, text: text.trim(), created_at: isoTs });
    }
    return comments;
  }

  comments(id: string, json: boolean): ExecResult {
    if (!json) {
      const result = this.run(['show', id]);
      if (!result.ok) return result;
      const lines = result.stdout.split('\n');
      const commentLines: string[] = [];
      let inComment = false;
      for (const line of lines) {
        if (/^## \[\w[\w-]*\]\s+\d{4}-\d{2}-\d{2}/.test(line)) {
          inComment = true;
        } else if (/^## \[/.test(line) || /^## (?!\[)/.test(line)) {
          inComment = false;
        }
        if (inComment) commentLines.push(line);
      }
      return { ok: true, stdout: commentLines.join('\n').trim() || 'No comments found.', stderr: '' };
    }
    const result = this.run(['show', id, '--json']);
    if (!result.ok) return result;
    try {
      const data = JSON.parse(result.stdout) as Record<string, unknown>;
      const body = (data['body'] ?? '') as string;
      const comments = this.parseBodyComments(body);
      return { ok: true, stdout: JSON.stringify(comments, null, 2), stderr: '' };
    } catch {
      return { ok: true, stdout: '[]', stderr: '' };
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
    coding: 'In Progress', review: 'In Progress',
    testing: 'In Progress', done: 'Done', merging: 'In Progress',
  };

  private static STATUS_TO_PHASE: Record<string, Phase | null> = {
    'to do': null, 'in progress': 'coding', 'done': 'done',
  };

  private run(args: string[]): ExecResult {
    return exec('backlog', args);
  }

  precheck(): ExecResult {
    const version = this.run(['--version']);
    if (!version.ok) {
      return { ok: false, stdout: '', stderr: 'backlog CLI is not installed or not in PATH. Install: npm i -g backlog.md' };
    }

    const git = exec('git', ['rev-parse', '--git-dir']);
    if (!git.ok) {
      return { ok: false, stdout: '', stderr: 'Not inside a git repository. backlog requires a git repo.' };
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

  show(id: string, json?: boolean): ExecResult {
    const result = this.run(['task', 'view', id, '--plain']);
    if (!json || !result.ok) return result;
    try {
      const text = result.stdout;
      const field = (pattern: RegExp): string | null => {
        const m = text.match(pattern);
        return m ? m[1].trim() : null;
      };
      const status = field(/Status:\s*(.+)/i) ?? field(/status:\s*(.+)/i);
      const priorityStr = field(/Priority:\s*(.+)/i) ?? field(/priority:\s*(.+)/i);
      const normalized = {
        id: field(/^#?\s*([\w-]+)/m) ?? id,
        title: field(/Title:\s*(.+)/i) ?? field(/^#\s+(.+)/m),
        status: status?.toLowerCase() ?? null,
        phase: status ? (BacklogProvider.STATUS_TO_PHASE[status.toLowerCase()] ?? null) : null,
        priority: priorityStr ? (BacklogProvider.PRIORITY_IN[priorityStr.toLowerCase()] ?? 2) : 2,
        type: field(/Type:\s*(.+)/i) ?? 'task',
        parent: field(/Parent:\s*(.+)/i) ?? null,
        external_ref: field(/Ref(?:erence)?:\s*(.+)/i) ?? null,
        created_at: null,
        updated_at: null,
        closed_at: null,
        assignee: field(/Assign(?:ee|ed):\s*(.+)/i) ?? null,
        notes: null,
        tags: [],
        blocked_by: [],
        blocking: [],
      };

      const labelsMatch = text.match(/Labels?:\s*(.+)/i);
      if (labelsMatch) {
        normalized.tags = labelsMatch[1].split(',').map((l: string) => l.trim()).filter(Boolean);
      }
      const depsMatch = text.match(/Depends?\s*(?:on)?:\s*(.+)/i);
      if (depsMatch) {
        normalized.blocked_by = depsMatch[1].split(',').map((d: string) => d.trim()).filter(Boolean);
      }

      const notesSection = text.match(/## (?:Implementation )?Notes\n([\s\S]*?)(?=\n## |$)/i);
      if (notesSection) normalized.notes = notesSection[1].trim();

      return { ok: true, stdout: JSON.stringify(normalized, null, 2), stderr: '' };
    } catch {
      return { ok: true, stdout: result.stdout, stderr: '' };
    }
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
    return this.run(['task', 'edit', id, '-s', 'In Progress']);
  }

  notes(id: string, content: string, rewrite: boolean): ExecResult {
    const flag = rewrite ? '--notes' : '--append-notes';
    return this.run(['task', 'edit', id, flag, content]);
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
  (beans is deprecated — use backlog instead)

Commands:
  precheck                              Test provider readiness
  capabilities                          Print provider capability flags
  create <title> --type --priority --description  Create ticket
  close <id> --reason <text>            Close ticket
  comment <id> <msg> --author <role>    Add comment
  comments <id> [--json]                List comments (plain text or JSON array)
  set-state <id> --phase --reason       Transition phase
  show <id> [--json]                    Show ticket details (plain text or JSON)
  list [--limit N]                      List tickets (default: 50)
  ready [--limit N]                     List unblocked tickets (default: 20)
  blocked                               List blocked tickets with deps
  add-dep <child> <depends-on>          Add dependency
  claim <id>                            Assign to current agent
  notes <id> <content> [--rewrite]      Update notes (beads only)
  dep-tree <epic-id>                    Show dependency tree (beads only)
  tag <id> <tag> [--remove]             Add/remove label (beads only)

Options:
  --provider <beads|beans|backlog>  Provider (or TICKET_PROVIDER env var)
  --limit N                         Max items for list/ready
  --json                            Output normalized JSON (for show, comments)
  --help                            Show this help`;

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
      return provider.show(id, flags['json'] === 'true');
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

    default:
      fail(`Unknown command '${command}'. Valid: precheck, capabilities, create, close, comment, comments, set-state, show, list, ready, blocked, add-dep, claim, notes, dep-tree, tag`);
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

if (parsed.provider !== 'beads' && parsed.provider !== 'beans' && parsed.provider !== 'backlog') {
  fail(`Unknown provider '${parsed.provider}'. Valid: beads, backlog (beans deprecated)`);
}

const providers: Record<ProviderName, () => TicketProvider> = {
  beads: () => new BeadsProvider(),
  beans: () => new BeansProvider(),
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
