// The environment of a child process: a fixed list, built here, so a variable of the server process never reaches the child.
// The one that matters is BEADS_DIR: the server's own value may name another graph, and `bd` would then read that graph.
const PASSED = ['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL'] as const

export function childEnv(extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = { BD_NO_DEP_TYPE_WARNING: '1' }
  for (const k of PASSED) {
    const v = process.env[k]
    if (v !== undefined) env[k] = v
  }
  return { ...env, ...extra }
}
