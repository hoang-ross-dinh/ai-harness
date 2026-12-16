import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CrewTree } from '../web/src/CrewTree'
import { PRESETS } from '../web/src/theme'
import { relativeText } from '../web/src/time'
import { groupWorkers, markOf } from '../web/src/view'
import { expected, fixtureCrew, stations } from './helpers'

const NOW = expected.now
const html = async (collapse = false) => renderToStaticMarkup(<CrewTree crew={await fixtureCrew()} now={NOW + 60_000} collapse={collapse} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
// A missing row throws, so a `not.toContain` check cannot pass on an empty string.
const rowOf = (h: string, id: string) => {
  const part = h.split(`data-station="${id}"`)[1]
  if (part === undefined) throw new Error(`no row for ${id}`)
  return part.split('data-station=')[0]!
}

describe('crew map', () => {
  it('shows the firstmate, every deck and every worker', async () => {
    const h = await html()
    for (const id of Object.keys(expected.marks)) expect(h, id).toContain(`data-station="${id}"`)
    expect(h).toContain('data-station="firstmate"')
    expect(h.match(/data-deck=/g)).toHaveLength(4)
  })

  it('puts each worker under its own deck', async () => {
    const h = await html()
    const deck = (id: string) => new RegExp(`data-deck="${id}".*?(?=data-deck=|$)`, 's').exec(h)![0]
    expect(deck('alpha-mate')).toContain('data-station="alpha-worker-4"')
    expect(deck('alpha-mate')).not.toContain('beta-worker-1')
    expect(deck('beta-mate')).toContain('data-station="beta-worker-1"')
  })

  it('shows the mark of every fixture agent: red ✖, ✓, yellow ◆', async () => {
    const all = stations(await fixtureCrew())
    const glyph = { working: '●', idle: '○', waiting: '◆', stopped: '✖', finished: '✓' } as const
    const h = await html()
    for (const [id, e] of Object.entries(expected.marks)) {
      const want = e.mark === 'done' ? 'finished' : (e.mark as keyof typeof glyph)
      expect(all[id]!.state, id).toBe(want)
      expect(markOf(all[id]!).glyph).toBe(glyph[want])
      expect(rowOf(h, id), id).toContain(glyph[want])
    }
    expect(markOf({ state: 'stopped' }).tone).toBe('stopped')
    expect(markOf({ state: 'waiting' }).tone).toBe('waiting')
  })

  it('ignores a stale permission marker', async () => {
    const h = await html()
    for (const id of expected.ignoredPermissionMarker) expect(rowOf(h, id)).not.toContain('◆')
  })

  it('shows the age and cuts the report to its cell with the full text on hover', async () => {
    const all = stations(await fixtureCrew())
    const w = all[expected.cutReport]!
    expect(w.last.length).toBeGreaterThan(80)
    const r = rowOf(await html(), expected.cutReport)
    expect(r).toContain('text-overflow:ellipsis')
    expect(r).toContain(`title="${w.last.replaceAll('&', '&amp;')}"`)
    expect(r).toContain(relativeText(w.lastAt, NOW + 60_000))
  })

  it('groups idle and finished workers behind one line in collapse mode', async () => {
    const crew = await fixtureCrew()
    const alpha = crew.decks[0]!.workers
    const { shown, hidden } = groupWorkers(alpha, true)
    expect(hidden).toBe(alpha.filter((w) => ['idle', 'finished'].includes(w.state)).length)
    expect(shown.every((w) => !['idle', 'finished'].includes(w.state))).toBe(true)
    const h = await html(true)
    expect(h).not.toContain('data-station="alpha-worker-2"') // finished
    expect(h).not.toContain('data-station="gamma-worker-1"') // idle
    expect(h).toContain('data-station="alpha-worker-4"') // stopped stays
    expect(h).toContain('+1 idle/done')
    expect(await html(false)).not.toContain('idle/done')
  })

  it('keeps every worker when collapse is off', () => {
    const ws = [{ state: 'idle' }, { state: 'working' }] as never
    expect(groupWorkers(ws, false)).toEqual({ shown: ws, hidden: 0 })
  })
})

describe('relative time', () => {
  it.each([
    [0, 'now'],
    [9_000, 'now'],
    [45_000, '45s'],
    [12 * 60_000, '12m'],
    [(2 * 60 + 40) * 60_000, '2h40m'],
    [2 * 3600_000, '2h'],
    [2 * 86400_000, '2d'],
  ])('age %i reads %s', (age, text) => expect(relativeText(1000, 1000 + age)).toBe(text))
  it('treats a future time as now and a missing time as --:--', () => {
    expect(relativeText(5000, 1000)).toBe('now')
    expect(relativeText(null, 1000)).toBe('--:--')
  })
})
