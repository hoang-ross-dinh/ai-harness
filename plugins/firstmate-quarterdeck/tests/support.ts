// Shared synthetic firstmate home and mods-API fakes for the quarterdeck tests.
import { mock } from 'claude-code/testing'

export const ROOT = '/fm'
export const MATE_HOME = '/mates/alpha'
export const SECONDMATES = `- alpha-mate - Owns alpha. (home: ${MATE_HOME}; scope: alpha; projects: none; added 2026-01-01)\n`
export const MSG = (at: string, body: string) => `schema=fm-task-inbox.v1\nat=${at}\n--\n${body}\n`

export function tree() {
  return new Map<string, string>([
    [`${ROOT}/bin/fm-session-start.sh`, '#!/usr/bin/env bash\n'],
    [`${ROOT}/AGENTS.md`, '# a firstmate home\n'],
    [`${MATE_HOME}/bin/fm-session-start.sh`, '#!/usr/bin/env bash\n'],
    [`${MATE_HOME}/AGENTS.md`, '# a second mate home\n'],
    [`${ROOT}/data/secondmates.md`, SECONDMATES],
    [`${ROOT}/state/alpha-mate.meta`, 'window=sess:fm-alpha-mate\nkind=secondmate\n'],
    [`${ROOT}/state/alpha-mate.status`, 'working [at=1767344400]: hello\n'],
    [`${ROOT}/state/other-ship.meta`, 'kind=ship\n'],
    [`${ROOT}/state/alpha-mate.inbox/002.msg`, MSG('2026-01-02T09:58:00Z', 'new steer')],
    [`${ROOT}/state/alpha-mate.inbox/handled/001.msg`, MSG('2026-01-02T09:50:00Z', 'old steer')],
    [`${MATE_HOME}/state/alpha-sample.meta`, 'window=sess:fm-alpha-sample\nkind=ship\n'],
    [`${MATE_HOME}/state/alpha-sample.status`, 'working [at=1767344460]: tests\n'],
  ])
}

export type Fs = Map<string, string>
export function fake(fs: Fs, over: { failRead?: Set<string>; hangRead?: Set<string>; tmux?: () => Promise<{ exitCode: number; stdout: string }> } = {}) {
  const calls = { exists: [] as string[], reads: [] as string[], lists: [] as string[], runs: [] as string[][] }
  const dirs = (dir: string) => {
    const out = new Map<string, { name: string; kind: 'file' | 'dir' | 'other' }>()
    for (const path of fs.keys()) {
      if (!path.startsWith(dir + '/')) continue
      const [first, ...rest] = path.slice(dir.length + 1).split('/')
      out.set(first, { name: first, kind: rest.length ? 'dir' : 'file' })
    }
    return [...out.values()]
  }
  const $ = {
    fs: {
      exists: async (p: string) => {
        calls.exists.push(p)
        return fs.has(p) || [...fs.keys()].some((k) => k.startsWith(p + '/')) // a directory exists when a file is under it
      },
      read: async (p: string) => {
        calls.reads.push(p)
        if (over.hangRead?.has(p)) return new Promise<string>(() => {})
        if (over.failRead?.has(p) || !fs.has(p)) throw new Error('EIO')
        return fs.get(p)!
      },
      list: async (d: string) => {
        calls.lists.push(d)
        const l = dirs(d)
        if (!l.length) throw new Error('ENOENT')
        return l
      },
    },
    process: {
      run: async (argv: string[]) => {
        calls.runs.push(argv)
        return over.tmux ? over.tmux() : { exitCode: 0, stdout: 'sess:fm-alpha-mate\nsess:fm-alpha-sample\n' }
      },
    },
  }
  return { $, calls }
}

export const START = { cwd: '/work', surface: 'terminal' as const, isInteractive: true }
export const COMMAND = { command: 'quarterdeck', args: '', origin: { kind: 'composer' as const }, presentation: { layout: 'main' as const, isFullscreen: false, columns: 80 } }

export function world(
  on: Parameters<typeof mock.env>[0],
  over: { tmux?: () => Promise<{ exitCode: number; stdout: string }>; hangRead?: Set<string>; env?: Record<string, string>; fs?: Fs; now?: number; store?: Record<string, unknown>; cwd?: string; cwdOf?: () => string; noCwd?: boolean; onBlit?: ($: any, n: number) => Promise<void> } = {},
) {
  mock.env(on, { FM_QUARTERDECK: '1', ...(over.env ?? {}) })
  on('session.cwd', async () => (over.noCwd ? { deny: 'no working directory' } : { value: over.cwdOf?.() ?? over.cwd ?? ROOT })) // the session working directory is the firstmate home
  const clock = mock.clock(on, { now: over.now ?? 0 })
  // The store is kept here (not mock.store) so the tests can read back what the mod set.
  const stored: Record<string, unknown> = { ...(over.store ?? {}) }
  on('store.get', async (_$, e) => ({ value: stored[(e as any).key] as never }))
  on('store.set', async (_$, e) => {
    stored[(e as any).key] = (e as any).value
    return { value: undefined }
  })
  on('store.delete', async (_$, e) => {
    delete stored[(e as any).key]
    return { value: undefined }
  })
  on('store.keys', async () => ({ value: Object.keys(stored) as never }))
  const fs = over.fs ?? tree()
  const { $: fake$, calls } = fake(fs, over)
  const pane = { ups: new Set<string>() }
  const refuse = new Set<string>() // ids the host will not place: the open answers isPlaced false (a pane below the width floor), and the pane waits undrawn
  const journal = { blits: [] as { key: string; cells: string; columns?: number; rows?: number }[], panesCalls: 0, opened: 0, closed: 0, invalidations: 0, writes: 0, registered: [] as { name: string; immediate?: boolean }[], toasts: [] as string[], opens: [] as { id: string; title?: string; focus?: boolean; closeOnEscape?: boolean; rows?: number }[] }
  on('ui.toast', async (_$, e) => {
    journal.toasts.push((e as any).text)
    return { value: undefined }
  })
  on('fs.write', async () => {
    journal.writes += 1
    return { deny: 'view only' }
  })
  on('session.start', async (_$, e) => ({ cwd: e.cwd }))
  on('command.register', async (_$, e) => {
    journal.registered.push({ name: e.name, immediate: e.immediate })
    return { value: { command: e.name } }
  })
  on('command.run', async () => ({}))
  on('ui.open', async (_$, e) => {
    journal.opened += 1
    journal.opens.push(e as never)
    pane.ups.add(e.id)
    return { value: refuse.has(e.id) ? { isPlaced: false, reason: 'below 110 columns' } : { isPlaced: true } } as never
  })
  on('ui.close', async (_$, e) => {
    journal.closed += 1
    pane.ups.delete(e.id)
    return { value: undefined }
  })
  on('ui.panes', async () => {
    journal.panesCalls += 1
    return { value: [...pane.ups].map((id) => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true })) }
  })
  on('ui.blit', async (_$, e) => {
    journal.blits.push({ key: e.key, cells: e.cells, columns: e.columns, rows: e.rows })
    await over.onBlit?.(_$, journal.blits.length) // a test may act while a frame is being painted
    return { value: {} }
  })
  on('ui.focus', async () => ({ value: {} as never }))
  on('ui.invalidate', async () => {
    journal.invalidations += 1
    return { value: undefined }
  })
  on('fs.exists', async (_$, e) => ({ value: await fake$.fs.exists(e.path) }))
  on('fs.read', async (_$, e) => {
    try {
      return { value: await fake$.fs.read(e.path) }
    } catch {
      return { deny: 'EIO' }
    }
  })
  on('fs.list', async (_$, e) => {
    try {
      return { value: await fake$.fs.list(e.path) as never }
    } catch {
      return { deny: 'ENOENT' }
    }
  })
  on('process.run', async (_$, e) => ({ value: { ...(await fake$.process.run([...e.argv])), stderr: '' } as never }))
  // The person closes the pane with Escape: the engine drops it and the mod's ui.close hook does not run.
  const escape = (id = 'quarterdeck') => {
    pane.ups.delete(id)
  }
  return { clock, calls, journal, fs, escape, stored, pane, refuse }
}


export const RENDER = { plugin: 'firstmate-quarterdeck', surface: 'terminal' as const, component: 'Pane' as const, requestId: 'quarterdeck', viewport: { columns: 50, rows: 30 }, props: { title: 'Quarterdeck', isFocused: false, bodyColumns: 50, placement: 'inline', scroll: { offset: 0, bodyRows: 28 }, view: {} } }

// CIELAB distance of two colours (rgb numbers) as a person sees them: with normal vision, or with protanopia or
// deuteranopia simulated (Machado 2009, severity 1).
const CVD = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
}
const lab = (rgb: number, view: keyof typeof CVD) => {
  const lin = [16, 8, 0].map((s) => (((rgb >> s) & 255) / 255) ** 2.2)
  const [r, g, b] = CVD[view].map((row) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])
  const xyz = [0.4124 * r + 0.3576 * g + 0.1805 * b, 0.2126 * r + 0.7152 * g + 0.0722 * b, 0.0193 * r + 0.1192 * g + 0.9505 * b]
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const [fx, fy, fz] = [xyz[0] / 0.95047, xyz[1], xyz[2] / 1.08883].map(f)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}
export const dE = (a: number, b: number, view: keyof typeof CVD = 'normal') => Math.hypot(...lab(a, view).map((v, i) => v - lab(b, view)[i]))
export const VIEWS = Object.keys(CVD) as (keyof typeof CVD)[]
