import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// A data folder in a temp location with the committed migrations applied. Tests never touch the real data folder.
export function tempData(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-test-'))
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, BRIDGE_DATA_DIR: dir }, stdio: 'pipe' })
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}
