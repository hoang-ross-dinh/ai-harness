// The reader and its screen choices, on an in-memory home with synthetic records.
import { describe, expect, it } from 'vitest'
import { createReader, createRecordReader } from '../src/record-reader.js'
import type { Fs } from '../src/record-types.js'

const MAIN = '/fm'
const enoent = () => Object.assign(new Error('missing'), { code: 'ENOENT' })

// An in-memory file system that logs each path it is asked for. A path in `broken` fails with an error that is not ENOENT.
function memFs(files: Map<string, string>, broken = new Set<string>()) {
  const asked: string[] = []
  const fs: Fs = {
    read: async (p) => {
      asked.push(p)
      if (broken.has(p)) throw new Error('EIO')
      const t = files.get(p)
      if (t === undefined) throw enoent()
      return t
    },
    list: async (d) => {
      asked.push(d + '/')
      const names = [...files.keys()].filter((p) => p.startsWith(d + '/') && !p.slice(d.length + 1).includes('/')).map((p) => p.slice(d.length + 1))
      if (!names.length && ![...files.keys()].some((p) => p.startsWith(d + '/'))) throw enoent()
      return names
    },
  }
  return { fs, asked }
}

function tree() {
  return new Map([
    [`${MAIN}/data/secondmates.md`, '- alpha-mate - A. (home: /homes/alpha; scope: s; projects: p; added 2026-01-01)\n- delta-mate - D. (host: box-1; root: /r; home: /remote/delta; scope: s; projects: p; added 2026-01-01)\n'],
    [`${MAIN}/state/alpha-mate.meta`, 'kind=secondmate\n'],
    [`${MAIN}/state/alpha-mate.status`, 'working [at=100]: hello\n'],
    [`${MAIN}/state/delta-mate.meta`, 'kind=secondmate\n'],
    ['/homes/alpha/state/a-ship.meta', 'kind=ship\n'],
    [`${MAIN}/state/remote-crew/delta-mate/.source`, 'delta-mate box-1 /remote/delta\n'],
    [`${MAIN}/state/remote-crew/delta-mate/.link`, 'live 100\n'],
    [`${MAIN}/state/remote-crew/delta-mate/windows`, 'sess:d-ship\n'],
    [`${MAIN}/state/remote-crew/delta-mate/state/d-ship.meta`, 'kind=ship\n'],
  ])
}

describe('the reader, the Bridge defaults', () => {
  it('reads the main home, a local home and the mirror of a remote route', async () => {
    const { fs } = memFs(tree())
    const r = await createReader(fs, async () => ['sess:x'])(MAIN)
    expect(Object.keys(r.files!.homes).sort()).toEqual(['alpha-mate', 'delta-mate', 'firstmate'])
    expect(r.files!.remote!['delta-mate']).toEqual({ windows: ['sess:d-ship'], link: 'live 100\n' })
    expect(r.files!.windows).toEqual(['sess:x'])
    expect(r.errors).toEqual([])
  })

  it('reports a missing second-mate list and an unsafe home', async () => {
    const { fs } = memFs(new Map())
    expect(await createReader(fs, async () => null)(MAIN)).toEqual({ files: null, errors: ['secondmates.md'] })
    expect(await createReader(fs, async () => null)('relative/home')).toEqual({ files: null, errors: ['home'] })
  })

  it('keeps the last good text of a record whose read fails, and reports it', async () => {
    const files = tree()
    const read = createRecordReader()
    await read(MAIN, memFs(files).fs, async () => null)
    const r = await read(MAIN, memFs(files, new Set([`${MAIN}/state/alpha-mate.status`])).fs, async () => null)
    expect(r.files!.homes.firstmate!.status['alpha-mate']).toContain('hello')
    expect(r.errors).toEqual(['alpha-mate.status'])
  })
})

describe('the reader, the screen choices', () => {
  it('mirrors false: reads no path of a mirror and gives no remote records', async () => {
    const { fs, asked } = memFs(tree())
    const r = await createReader(fs, async () => null, { mirrors: false })(MAIN)
    expect(asked.filter((p) => p.includes('remote-crew'))).toEqual([])
    expect(Object.keys(r.files!.homes).sort()).toEqual(['alpha-mate', 'firstmate'])
    expect(r.files!.remote).toEqual({})
  })

  it('checkIds false: reads a route id that checkRoutes refuses', async () => {
    const files = tree()
    files.set(`${MAIN}/data/secondmates.md`, '- __proto__ - P. (home: /homes/p; scope: s; projects: p; added 2026-01-01)\n')
    files.set(`${MAIN}/state/__proto__.meta`, 'kind=secondmate\n')
    files.set('/homes/p/state/x.meta', 'kind=ship\n')
    const strict = await createReader(memFs(files).fs, async () => null)(MAIN)
    expect(Object.keys(strict.files!.homes)).toEqual(['firstmate'])
    expect(strict.errors).toEqual(['__proto__.route'])
    const open = await createReader(memFs(files).fs, async () => null, { checkIds: false })(MAIN)
    expect(Object.keys(open.files!.homes)).toEqual(['firstmate', '__proto__'])
  })

  it('selfHome: a home with no second-mate list is one deck named after its folder', async () => {
    const files = new Map([[`${MAIN}/state/a-ship.meta`, 'kind=ship\n']])
    const r = await createReader(memFs(files).fs, async () => null, { selfHome: true })(MAIN)
    expect(r.files!.secondmates).toContain('- fm - this home (home: /fm;')
    expect(Object.keys(r.files!.homes.fm!.meta)).toEqual(['a-ship'])
    expect(Object.keys(r.files!.homes.firstmate!.meta)).toEqual([])
  })

  it('each read uses the file system it is given, and the caches outlive it', async () => {
    const files = tree()
    const read = createRecordReader({ mirrors: false })
    const first = memFs(files)
    await read(MAIN, first.fs, async () => null)
    files.delete(`${MAIN}/state/alpha-mate.status`)
    const second = memFs(files)
    const r = await read(MAIN, second.fs, async () => null)
    expect(second.asked).toContain(`${MAIN}/state/alpha-mate.status`)
    expect(r.files!.homes.firstmate!.status['alpha-mate']).toContain('hello') // a file that disappears keeps its last text
  })

  it('two reads that overlap each keep their own file system and errors', async () => {
    const files = tree()
    const read = createRecordReader({ mirrors: false })
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const slow = memFs(files)
    const hung: Fs = { read: async (p) => (await gate, slow.fs.read(p)), list: async (d) => (await gate, slow.fs.list(d)) }
    const first = read(MAIN, hung, async () => null)
    const broken = memFs(files, new Set([`${MAIN}/state/alpha-mate.meta`]))
    const second = await read(MAIN, broken.fs, async () => null)
    release()
    const late = await first
    expect(second.errors).toEqual(['alpha-mate.meta'])
    expect(late.errors).toEqual([])
    expect(slow.asked).toContain(`${MAIN}/state/alpha-mate.status`)
  })
})
