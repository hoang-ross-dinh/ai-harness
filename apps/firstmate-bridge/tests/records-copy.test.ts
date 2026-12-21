// server/crew/records/ is the generated copy of the shared records package (packages/firstmate-records). This fails when the
// copy drifts from its source, so a hand edit there cannot pass unnoticed.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('the shared records copy', () => {
  it('is in step with packages/firstmate-records/src', () => {
    const r = spawnSync('sh', [join(import.meta.dirname, '../../../packages/firstmate-records/scripts/sync.sh'), '--check'], { encoding: 'utf8' })
    expect(r.stdout + r.stderr).toContain('both copies in step')
    expect(r.status).toBe(0)
  })
})
