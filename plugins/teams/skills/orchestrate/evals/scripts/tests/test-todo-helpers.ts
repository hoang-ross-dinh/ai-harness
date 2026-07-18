#!/usr/bin/env node --experimental-strip-types
/**
 * Unit tests for parseTodos/renderTodos helpers in ticket-system.ts.
 * Verifies the parse ↔ render roundtrip and edge cases.
 *
 * Run: node --experimental-strip-types evals/scripts/tests/test-todo-helpers.ts
 */

// ─── Inline copies of the helpers (same logic as ticket-system.ts) ──────────

interface TodoItem {
  text: string;
  done: boolean;
  author: string;
  created: string;
}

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

// ─── Test Runner ────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, detail?: string): void {
  if (condition) {
    console.log(`  ✓ ${name}`);
    passed++;
  } else {
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

function assertEq(actual: unknown, expected: unknown, name: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  assert(a === e, name, `expected ${e}, got ${a}`);
}

// ─── Tests ──────────────────────────────────────────────────────────────────

console.log('parseTodos:');

assertEq(parseTodos(''), [], 'empty string → empty array');
assertEq(parseTodos('Some random notes'), [], 'non-todo text → empty array');

assertEq(
  parseTodos('- [ ] Fix null guard — @coder (2026-07-18)'),
  [{ done: false, text: 'Fix null guard', author: 'coder', created: '2026-07-18' }],
  'single open item'
);

assertEq(
  parseTodos('- [x] Add metrics — @reviewer (2026-07-18)'),
  [{ done: true, text: 'Add metrics', author: 'reviewer', created: '2026-07-18' }],
  'single done item'
);

assertEq(
  parseTodos(
    '- [ ] Fix null guard — @coder (2026-07-18)\n' +
    '- [x] Add metrics — @reviewer (2026-07-19)\n' +
    '- [ ] Refactor helper — @tech-lead (2026-07-20)'
  ),
  [
    { done: false, text: 'Fix null guard', author: 'coder', created: '2026-07-18' },
    { done: true, text: 'Add metrics', author: 'reviewer', created: '2026-07-19' },
    { done: false, text: 'Refactor helper', author: 'tech-lead', created: '2026-07-20' },
  ],
  'multiple items with mixed status'
);

assertEq(
  parseTodos('- [ ] No timestamp item — @coder'),
  [{ done: false, text: 'No timestamp item', author: 'coder', created: 'unknown' }],
  'missing timestamp → "unknown"'
);

assertEq(
  parseTodos('- [ ] Item with special chars: foo/bar.py — @coder (2026-07-18)'),
  [{ done: false, text: 'Item with special chars: foo/bar.py', author: 'coder', created: '2026-07-18' }],
  'text with special characters preserved'
);

console.log('\nrenderTodos:');

assertEq(renderTodos([]), '', 'empty array → empty string');

assertEq(
  renderTodos([{ text: 'Fix guard', done: false, author: 'coder', created: '2026-07-18' }]),
  '- [ ] Fix guard — @coder (2026-07-18)',
  'single open item renders correctly'
);

assertEq(
  renderTodos([{ text: 'Fix guard', done: true, author: 'coder', created: '2026-07-18' }]),
  '- [x] Fix guard — @coder (2026-07-18)',
  'single done item renders correctly'
);

assertEq(
  renderTodos([
    { text: 'First', done: false, author: 'coder', created: '2026-07-18' },
    { text: 'Second', done: true, author: 'reviewer', created: '2026-07-19' },
  ]),
  '- [ ] First — @coder (2026-07-18)\n- [x] Second — @reviewer (2026-07-19)',
  'multiple items joined by newline'
);

console.log('\nRoundtrip (render → parse → render):');

const original: TodoItem[] = [
  { done: false, text: 'Fix null guard in processor.py', author: 'coder', created: '2026-07-18' },
  { done: true, text: 'Add metric counter for None-parcel calls', author: 'reviewer', created: '2026-07-18' },
  { done: false, text: 'Refactor the helper', author: 'tech-lead', created: '2026-07-20' },
];

const rendered = renderTodos(original);
const reparsed = parseTodos(rendered);
const rerendered = renderTodos(reparsed);

assertEq(reparsed, original, 'parse(render(items)) === items');
assertEq(rerendered, rendered, 'render(parse(render(items))) === render(items)');

console.log('\nDone mark simulation:');

const items = parseTodos(
  '- [ ] Item A — @coder (2026-07-18)\n- [ ] Item B — @reviewer (2026-07-19)'
);
items[0].done = true;
const afterDone = renderTodos(items);
assertEq(
  afterDone,
  '- [x] Item A — @coder (2026-07-18)\n- [ ] Item B — @reviewer (2026-07-19)',
  'marking first item done preserves second item'
);

const reparsedAfter = parseTodos(afterDone);
assert(reparsedAfter[0].done === true, 'reparsed item 0 is done');
assert(reparsedAfter[1].done === false, 'reparsed item 1 is still open');

// ─── Summary ────────────────────────────────────────────────────────────────

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
