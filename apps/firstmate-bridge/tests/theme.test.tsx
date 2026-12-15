import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CHOICES } from '../server/settings/choices'
import { CrewTree } from '../web/src/CrewTree'
import { Legend } from '../web/src/Legend'
import { MessagePanel } from '../web/src/MessagePanel'
import { HUES, PRESETS, boxRows, identityOf, presetOf } from '../web/src/theme'
import { expected, fixtureCrew } from './helpers'

const NOW = expected.now + 60_000
const cssColour = (hex: string) => `color:${hex}`

describe('colour presets', () => {
  it('has one preset for each choice, with every hue as a hex colour', () => {
    expect(Object.keys(PRESETS)).toEqual([...CHOICES.preset])
    for (const p of Object.values(PRESETS)) for (const h of HUES) expect(p.hues[h]).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('keeps the Quarterdeck colours of the default preset', () => {
    expect(PRESETS.default.hues).toMatchObject({ working: '#00d75f', waiting: '#d7af00', stopped: '#d70000', down: '#87afff' })
    expect(PRESETS['colour-blind'].hues.working).toBe('#56b4e9')
  })

  it('gives monochrome grays only and no identity colour', () => {
    const { hues, identity } = PRESETS.monochrome
    for (const h of HUES) expect(hues[h].slice(1, 3) === hues[h].slice(3, 5) && hues[h].slice(3, 5) === hues[h].slice(5, 7), h).toBe(true)
    expect(identity).toEqual([])
    expect(identityOf(PRESETS.monochrome, 0)).toBeUndefined()
  })

  it('cycles the identity colours over the decks', () => {
    const p = PRESETS.default
    expect(identityOf(p, 0)).toBe(p.identity[0])
    expect(identityOf(p, p.identity.length)).toBe(p.identity[0])
  })

  it('falls back to the default for an unknown name', () => {
    expect(presetOf('nope')).toBe(PRESETS.default)
    expect(presetOf(undefined)).toBe(PRESETS.default)
  })

  it('colours the marks of the map from the chosen preset', async () => {
    const crew = await fixtureCrew()
    for (const name of CHOICES.preset) {
      const h = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS[name]} closed={new Set()} onToggle={() => undefined} />)
      // The stopped mark is red in the default preset and a gray in monochrome: the glyph is the same, the colour follows the preset.
      expect(h, name).toContain(`${cssColour(PRESETS[name].hues.stopped)};font-family`)
      expect(h, name).toMatch(new RegExp(`${cssColour(PRESETS[name].hues.stopped)};[^"]*" role="img" aria-label="stopped"`))
      expect(h, name).toMatch(new RegExp(`${cssColour(PRESETS[name].hues.waiting)};[^"]*" role="img" aria-label="waiting for your answer"`))
    }
  })

  it('colours the deck names and the branch lines with the identity colours', async () => {
    const crew = await fixtureCrew()
    const h = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS.default} closed={new Set()} onToggle={() => undefined} />)
    expect(h).toContain(`border-left:1px solid ${PRESETS.default.identity[0]}`)
    expect(h).toContain(`${cssColour(PRESETS.default.identity[1]!)}"`)
    const mono = renderToStaticMarkup(<CrewTree crew={crew} now={NOW} collapse={false} preset={PRESETS.monochrome} closed={new Set()} onToggle={() => undefined} />)
    expect(mono).toContain(`border-left:1px solid ${PRESETS.monochrome.hues.lane}`)
  })

  it('colours the arrows of the messages and the legend', async () => {
    const { messages } = await fixtureCrew()
    const preset = PRESETS['high-contrast']
    const box = renderToStaticMarkup(<MessagePanel messages={messages} now={NOW} format="dynamic" rows={15} preset={preset} />)
    expect(box).toContain(`${cssColour(preset.hues.down)}" title="instruction"`)
    expect(box).toContain(`${cssColour(preset.hues.up)}" title="report"`)
    const legend = renderToStaticMarkup(<Legend preset={preset} />)
    expect(legend).toContain(`${cssColour(preset.hues.down)};display:inline-block;width:4.5em">▼`)
    expect(legend).toContain(`${cssColour(preset.hues.working)};display:inline-block;width:4.5em">●`)
  })
})

describe('message rows', () => {
  it('accepts every Box choice and shows that many rows, up to the messages there are', async () => {
    const { messages } = await fixtureCrew()
    const many = Array.from({ length: 15 }, (_, i) => ({ ...messages[0]!, id: `m${i}` }))
    for (const c of CHOICES.box) {
      const h = renderToStaticMarkup(<MessagePanel messages={many} now={NOW} format="dynamic" rows={boxRows(c)} preset={PRESETS.default} />)
      expect(h.match(/data-message=/g), c).toHaveLength(Number(c))
    }
    expect(boxRows('5')).toBe(5)
  })
})
