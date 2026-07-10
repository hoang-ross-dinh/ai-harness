#!/usr/bin/env -S node --experimental-strip-types
// team-journal.ts — Formats comments --json output into Teams Journal plain text
// Usage: $TICKET_CLI comments <id> --json | ./team-journal.ts

const chunks: string[] = [];

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => chunks.push(chunk));
process.stdin.on('end', () => {
  const input = chunks.join('');
  if (!input.trim()) {
    console.error('No input. Usage: $TICKET_CLI comments <id> --json | ./team-journal.ts');
    process.exit(1);
  }

  let comments: { author: string; text: string; created_at: string | null }[];
  try {
    comments = JSON.parse(input);
  } catch {
    console.error('Invalid JSON input.');
    process.exit(1);
  }

  if (!Array.isArray(comments) || !comments.length) {
    console.log('## Teams Journal\n\nNo comments.');
    process.exit(0);
  }

  comments.sort((a, b) => {
    if (!a.created_at) return -1;
    if (!b.created_at) return 1;
    return a.created_at.localeCompare(b.created_at);
  });

  const fmt = new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  });

  function formatTs(iso: string | null): string {
    if (!iso) return 'unknown';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const parts = fmt.formatToParts(d);
    const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
  }

  const entries = comments.map(c =>
    `*${c.author}* — ${formatTs(c.created_at)}:\n${c.text}`
  );

  console.log(`## Teams Journal\n\n${entries.join('\n---\n')}`);
});
