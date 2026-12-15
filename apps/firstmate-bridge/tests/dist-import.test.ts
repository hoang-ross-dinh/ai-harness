import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const dist = resolve('dist/server/server')
const built = existsSync(resolve(dist, 'main.js'))
if (!built) console.warn('dist-import: skipped, run `npm run build` first to check the compiled server')

// A child Node process loads the compiled files, because Vitest's own resolver adds missing file extensions and would hide the failure.
// `main.js` is left out on purpose: it starts the server as a side effect. `settings/store.js` pulls in the generated Prisma client.
describe.skipIf(!built)('compiled server', () => {
  it.each(['server.js', 'settings/store.js'])('imports %s under plain Node ESM', (file) => {
    const url = pathToFileURL(resolve(dist, file)).href
    expect(() => execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(url)})`], { stdio: 'pipe' })).not.toThrow()
  })
})
