// The page of a remote deck: a cloud icon and the route host on the mate line, no link mark while the link is live, and the last known state in a dim style with a link mark
// and the text `link lost <age> (<reason>)` on the mate line while it is lost.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Crew } from '../server/crew/types'
import { CrewTree } from '../web/src/CrewTree'
import { demoCrew } from '../web/src/demo'
import { PRESETS } from '../web/src/theme'
import { LINK_MARK, linkText } from '../web/src/view'
import { expected, fixtureCrew } from './helpers'

const NOW = expected.now
const render = (crew: Crew, collapse = false) => renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={collapse} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
const rowOf = (h: string, id: string) => {
  const part = h.split(`data-station="${id}"`)[1]
  if (part === undefined) throw new Error(`no row for ${id}`)
  return part.split('data-station=')[0]!
}
const lost = async (at: number | null = NOW - 4 * 60_000, reason = 'box unreachable'): Promise<Crew> => {
  const crew = await fixtureCrew()
  crew.decks.find((d) => d.mate.id === 'delta-mate')!.link = { state: 'lost', at, reason }
  return crew
}

describe('remote deck with a live link', () => {
  it('has no link mark, no link text and no dim row', async () => {
    const h = render(await fixtureCrew())
    for (const id of ['delta-mate', 'delta-worker-1', 'delta-worker-2']) {
      const row = rowOf(h, id)
      expect(row, id).not.toContain('data-link-mark')
      expect(row, id).not.toContain('data-link-text')
      expect(row, id).not.toContain('data-dim')
    }
    expect(h).not.toContain(LINK_MARK)
  })

  it('shows the cloud icon and the host tag right after the mate name, with no link mark', async () => {
    const row = rowOf(render(await fixtureCrew()), 'delta-mate')
    expect(row).toContain('data-remote-icon')
    expect(row).toContain('aria-label="remote mate on example-box"')
    expect(row).toContain('title="remote mate on example-box"')
    expect(row).toContain('<span data-remote-host')
    expect(row.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')).toMatch(/delta-mate example-box working/)
    expect(row).not.toContain('data-link-mark')
    expect(row).not.toContain('data-dim')
  })

  it('shows no cloud icon or host tag on a local deck or on a worker', async () => {
    const h = render(await fixtureCrew())
    for (const id of ['alpha-mate', 'beta-mate', 'gamma-mate', 'delta-worker-1', 'delta-worker-2']) {
      expect(rowOf(h, id), id).not.toMatch(/data-remote-icon|data-remote-host/)
    }
  })

  it('shows the workers of the mirror under the remote mate, with their marks', async () => {
    const h = render(await fixtureCrew())
    expect(new RegExp('data-deck="delta-mate".*data-station="delta-worker-1".*data-station="delta-worker-2"', 's').test(h)).toBe(true)
    expect(rowOf(h, 'delta-worker-2')).toContain('data-state="waiting"')
  })
})

describe('remote deck with a lost link', () => {
  it('draws the link mark and the text on the mate line', async () => {
    const row = rowOf(render(await lost()), 'delta-mate')
    expect(row).toContain('data-link-mark')
    expect(row).toContain(LINK_MARK)
    expect(row).toContain('link lost 4m (box unreachable)')
  })

  it('reads the link mark, the name, the cloud icon, the host and the link text in this order, with no state word', async () => {
    const row = rowOf(render(await lost()), 'delta-mate')
    const text = row.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
    expect(text).toContain(`${LINK_MARK} delta-mate example-box link lost 4m (box unreachable) `)
    expect(row.indexOf('data-link-mark')).toBeLessThan(row.indexOf('data-remote-icon'))
    expect(row.indexOf('data-remote-icon')).toBeLessThan(row.indexOf('data-remote-host'))
    expect(row.indexOf('data-remote-host')).toBeLessThan(row.indexOf('data-link-text'))
  })

  it('draws every worker in the dim style, with its last state', async () => {
    const h = render(await lost())
    for (const [id, state] of [['delta-worker-1', 'working'], ['delta-worker-2', 'waiting']] as const) {
      const row = rowOf(h, id)
      expect(row, id).toContain('data-dim')
      expect(row, id).toContain('opacity:0.55')
      expect(row, id).toContain(`data-state="${state}"`)
    }
  })

  it('keeps the mate row bright and leaves every other deck alone', async () => {
    const h = render(await lost())
    expect(rowOf(h, 'delta-mate')).not.toContain('data-dim')
    expect(rowOf(h, 'alpha-mate')).not.toContain('data-link-mark')
    expect(rowOf(h, 'alpha-worker-1')).not.toContain('data-dim')
    expect(h.match(/data-link-mark/g)).toHaveLength(1)
  })

  it('draws the link mark of a folded deck too, because the mate line stays', async () => {
    const crew = await lost()
    const h = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS.default} closed={new Set(['delta-mate'])} onToggle={() => undefined} />)
    expect(rowOf(h, 'delta-mate')).toContain('link lost 4m (box unreachable)')
  })

  it('reads the age from the clock of the page, so the text grows older with no new record', async () => {
    const crew = await lost()
    expect(renderToStaticMarkup(<CrewTree crew={crew} now={NOW + 60_000} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)).toContain('link lost 5m (box unreachable)')
  })

  it('escapes the reason, which comes from a file', async () => {
    const h = render(await lost(NOW, '<img src=x onerror=1>'))
    expect(h).not.toContain('<img')
    expect(h).toContain('&lt;img')
  })
})

describe('link text', () => {
  it('is null for a live link and for a deck with no link', () => {
    expect(linkText({ state: 'live' }, NOW)).toBeNull()
    expect(linkText(undefined, NOW)).toBeNull()
  })
  it('leaves the age out when no record says when the link was lost', () => {
    expect(linkText({ state: 'lost', at: null, reason: 'no link record' }, NOW)).toBe('link lost (no link record)')
  })
  it('reads `now` for a loss under 10 seconds old', () => {
    expect(linkText({ state: 'lost', at: NOW - 3000, reason: 'x' }, NOW)).toBe('link lost now (x)')
  })
})

describe('demo remote deck', () => {
  const BASE = Date.UTC(2026, 0, 1, 12, 0, 0)
  const at = (s: number) => renderToStaticMarkup(<CrewTree crew={demoCrew(BASE, BASE + s * 1000)} now={BASE + s * 1000} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)

  it('shows the link mark and dim workers while the link is lost, and neither before 30 s or from 45 s', () => {
    for (const s of [0, 29]) expect(at(s)).not.toContain('data-link-mark')
    const lost = at(42)
    expect(lost).toContain('link lost 12s (box unreachable)')
    expect(rowOf(lost, 'worker-12')).toContain('data-dim')
    expect(rowOf(lost, 'worker-13')).toContain('data-dim')
    for (const s of [45, 64]) expect(at(s)).not.toContain('data-dim')
  })

  it('keeps the cloud icon and the host tag of mate-remote before, during and after the link loss', () => {
    for (const s of [0, 42, 64]) expect(rowOf(at(s), 'mate-remote'), `${s}s`).toContain('aria-label="remote mate on example-box"')
  })
})
