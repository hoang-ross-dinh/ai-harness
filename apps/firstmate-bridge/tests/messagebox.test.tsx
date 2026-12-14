import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BOX_ROWS, MessageBox } from '../web/src/MessageBox'
import { relativeText } from '../web/src/time'
import { expected, fixtureCrew } from './helpers'

const esc = (t: string) => t.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const NOW = expected.now + 60_000

describe('messages box', () => {
  it('shows the newest messages, 5 rows by default, newest first', async () => {
    const { messages } = await fixtureCrew()
    expect(messages.length).toBeGreaterThan(BOX_ROWS)
    const h = renderToStaticMarkup(<MessageBox messages={messages} now={NOW} format="dynamic" />)
    expect(h.match(/data-message=/g)).toHaveLength(BOX_ROWS)
    messages.slice(0, BOX_ROWS).forEach((m) => expect(h).toContain(`data-message="${esc(m.id)}"`))
    expect(h.indexOf(esc(messages[0]!.id))).toBeLessThan(h.indexOf(esc(messages[1]!.id)))
  })

  it('shows time, sender, receiver and text, with the full text on hover', async () => {
    const { messages } = await fixtureCrew()
    const m = messages[0]!
    const h = renderToStaticMarkup(<MessageBox messages={[m]} now={NOW} format="dynamic" />)
    expect(h).toContain(relativeText(m.at, NOW))
    expect(h).toContain(esc(`${m.from} → ${m.to}`))
    expect(h).toContain(`title="${esc(m.text)}"`)
    expect(h).toContain('text-overflow:ellipsis')
  })

  it('shows the long fixture message cut, with all its text in the title', async () => {
    const { messages } = await fixtureCrew()
    const m = messages.find((x) => x.to === expected.cutMessage)!
    expect(m.text.length).toBeGreaterThan(100)
    expect(renderToStaticMarkup(<MessageBox messages={[m]} now={NOW} format="dynamic" />)).toContain(`title="${esc(m.text)}"`)
  })

  it('marks an instruction ▼ and a report ▲', async () => {
    const { messages } = await fixtureCrew()
    const down = messages.find((m) => m.dir === 'down')!
    const up = messages.find((m) => m.dir === 'up')!
    expect(renderToStaticMarkup(<MessageBox messages={[down]} now={NOW} format="dynamic" />)).toContain('▼')
    expect(renderToStaticMarkup(<MessageBox messages={[up]} now={NOW} format="dynamic" />)).toContain('▲')
  })

  it('says so when there is no message', () => {
    expect(renderToStaticMarkup(<MessageBox messages={[]} now={NOW} format="dynamic" />)).toContain('no messages')
  })
})
