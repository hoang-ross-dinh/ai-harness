// The guarantees of the source text. Both screens run these files: the Bridge in Node and in a browser bundle, the Quarterdeck in
// the Claude Code mod host. So a source file may import only its siblings, and the reader may neither write nor reach a network.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = join(import.meta.dirname, '..', 'src')
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'))
const text = (f: string) => readFileSync(join(dir, f), 'utf8')

describe('the source', () => {
  it('has the five record files, each named record-*.ts, so the copies never meet a screen file of the same name', () => {
    expect(files.sort()).toEqual(['record-crew.ts', 'record-parse.ts', 'record-reader.ts', 'record-tasks.ts', 'record-types.ts'])
  })

  it('imports only its own files, with a .js specifier, and imports types with `import type`', () => {
    for (const f of files) {
      for (const m of text(f).matchAll(/^(import|export)\b[^\n]*\bfrom\s+'([^']+)'/gm)) expect(m[2], f).toMatch(/^\.\/record-[a-z]+\.js$/)
      expect(text(f), f).not.toMatch(/\brequire\(|\bimport\(/)
    }
    expect(text('record-types.ts')).not.toMatch(/^import /m)
  })

  it('writes nothing, opens no connection and starts no process', () => {
    const src = files.map(text).join('\n')
    expect(src).not.toMatch(/writeFile|appendFile|createWriteStream|rename|unlink|\brm\b|rmdir|mkdir|copyFile|truncate|symlink|chmod/)
    expect(src).not.toMatch(/node:|\bfetch\(|XMLHttpRequest|WebSocket|\bssh\b|\bscp\b|rsync|execFile|spawn\(/)
  })
})
