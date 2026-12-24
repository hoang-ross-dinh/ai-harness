// The two settings of `<home>/.tasks.toml` that the Bridge needs, read with the rules of the firstmate scripts that read the same file
// (fm-tasks-axi-lib.sh): a `#` starts a comment anywhere on a line, the backend is the root `backend` key with a quoted value, and the
// beads settings are the keys of the `[beads]` section. Nothing else is read, so the Bridge and the comment script agree on the backend.
export interface TasksToml {
  backend?: string
  beads: { path?: string; binary?: string }
}

const quoted = (v: string) => /^"[^"]*"$/.test(v) || /^'[^']*'$/.test(v)

export function parseTasksToml(text: string): TasksToml {
  const out: TasksToml = { beads: {} }
  let section = '' // '' is the root, before the first section header
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s*#.*/, '').trim()
    if (/^\[[^\]]+\]$/.test(line)) {
      section = line.slice(1, -1)
      continue
    }
    const m = /^([A-Za-z_][\w-]*)\s*=\s*(.*)$/.exec(line)
    if (!m) continue
    const [, key, value] = m as unknown as [string, string, string]
    if (section === '' && key === 'backend' && quoted(value) && out.backend === undefined) out.backend = value.slice(1, -1)
    // The scripts strip a quote at each end without requiring a pair, so a bare value is read too.
    else if (section === 'beads' && (key === 'path' || key === 'binary') && out.beads[key] === undefined) out.beads[key] = value.replace(/^["']|["']$/g, '')
  }
  return out
}
