// The markdown of ticket text and comments: the reader, the safety of what it draws, and the places that use it.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Task } from '../server/crew/records/record-tasks'
import type { Comment, Thread } from '../web/src/comments'
import { CommentsView } from '../web/src/CommentsSection'
import { Markdown } from '../web/src/Markdown'
import { MARKDOWN_MAX, parseBlocks, parseInline, parseMarkdown, safeHref } from '../web/src/mdparse'
import { SendPanelView } from '../web/src/SendBar'
import { TaskDetail } from '../web/src/TaskModal'

const wrap = (node: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
const md = (text: string) => renderToStaticMarkup(<Markdown text={text} />)

describe('markdown reader', () => {
  it('reads emphasis, inline code and links', () => {
    expect(parseInline('a **b** *c* `d` [e](https://x.test/p)')).toEqual([
      'a ',
      { t: 'b', c: ['b'] },
      ' ',
      { t: 'i', c: ['c'] },
      ' ',
      { t: 'code', text: 'd' },
      ' ',
      { t: 'a', href: 'https://x.test/p', c: ['e'] },
    ])
  })

  it('reads headings, lists, quotes, fences and rules as blocks', () => {
    const blocks = parseBlocks('# Title\n\nFirst line\nsecond line\n\n- one\n- two\n\n1. a\n2. b\n\n> quoted\n\n```\ncode **not bold**\n```\n\n---')
    expect(blocks.map((b) => b.t)).toEqual(['h', 'p', 'list', 'list', 'quote', 'code', 'hr'])
    expect(blocks[2]).toMatchObject({ ordered: false })
    expect(blocks[3]).toMatchObject({ ordered: true })
    expect(blocks[5]).toEqual({ t: 'code', text: 'code **not bold**' })
  })

  it('keeps a single newline as a line break and an indented line as part of its item', () => {
    expect(parseBlocks('a\nb')[0]).toEqual({ t: 'p', c: ['a', { t: 'br' }, 'b'] })
    expect(parseBlocks('- one\n  more\n- two')[0]).toMatchObject({ items: [['one', { t: 'br' }, 'more'], ['two']] })
  })

  it('treats an unclosed fence as code to the end and unmatched markers as text', () => {
    expect(parseBlocks('```\nopen')[0]).toEqual({ t: 'code', text: 'open' })
    expect(parseInline('2 * 3 and **open')).toEqual(['2 * 3 and **open'])
  })

  it('does not parse a text over the size limit', () => {
    const blocks = parseMarkdown('**b** '.repeat(MARKDOWN_MAX))
    expect(blocks).toHaveLength(1)
    expect(JSON.stringify(blocks)).not.toContain('"t":"b"')
  })

  it('ends on a long run of markers', () => {
    const start = Date.now()
    parseMarkdown('*'.repeat(5000) + '[' .repeat(2000) + '`'.repeat(2000))
    expect(Date.now() - start).toBeLessThan(2000)
  })
})

describe('markdown safety', () => {
  it('shows raw HTML as characters and draws no tag from it', () => {
    const h = md('<script>alert(1)</script> <img src=x onerror=alert(1)> <b>markup</b> <a href="javascript:alert(1)">x</a>')
    expect(h).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(h).toContain('&lt;b&gt;markup&lt;/b&gt;')
    expect(h).not.toMatch(/<(script|img|b|a)[\s>]/)
  })

  it('shows HTML inside emphasis, links, headings, quotes and code as characters too', () => {
    const h = md('**<i onclick=1>x</i>**\n\n# <u>h</u>\n\n> <s>q</s>\n\n```\n<svg onload=1>\n```\n\n[<em>l</em>](https://x.test)')
    expect(h).not.toMatch(/<(i|u|s|svg|em) /)
    expect(h).not.toContain('<u>')
    expect(h).not.toContain('<s>')
    expect(h).not.toContain('<em>l')
    expect(h).toContain('&lt;svg onload=1&gt;')
  })

  it('draws a link only for http, https and mailto', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', '//evil.test/x', '/relative', 'file:///etc/passwd', ' javascript:alert(1)']) {
      const h = md(`[label](${bad})`)
      expect(h, bad).not.toContain('<a ')
      expect(h, bad).not.toContain('href=')
      expect(h, bad).toContain('label')
    }
    expect(md('[x](javascript:alert(1)) end')).not.toMatch(/\)\s*\)/)
    expect(parseInline('[x](javascript:alert(1)) end')).toEqual(['x', ' end'])
    expect(md('[w](https://x.test/A_(b))')).toContain('href="https://x.test/A_(b)"')
    expect(md('[ok](https://x.test/a)')).toContain('href="https://x.test/a"')
    expect(md('[mail](mailto:a@x.test)')).toContain('href="mailto:a@x.test"')
    expect([safeHref('https://x.test'), safeHref('javascript:x'), safeHref('https://x.test/"onclick=')]).toEqual(['https://x.test', undefined, undefined])
  })

  it('opens every link in a new tab without an opener', () => {
    expect(md('[a](https://x.test) https://y.test/b')).toMatch(/<a href="https:\/\/x\.test" target="_blank" rel="noopener noreferrer">a<\/a>.*<a href="https:\/\/y\.test\/b" target="_blank" rel="noopener noreferrer">/)
  })

  it('links a bare address without the punctuation after it', () => {
    expect(md('See https://x.test/pull/7).')).toContain('<a href="https://x.test/pull/7"')
    expect(md('See https://x.test/pull/7).')).toContain('</a>).')
  })

  it('has no dangerouslySetInnerHTML in the page code', () => {
    const dir = join(__dirname, '../web/src')
    for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n))) expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML|innerHTML/)
  })
})

describe('places that show markdown', () => {
  const comment = (id: string, t: string): Comment => ({ id, text: t, state: 'saved', locked: false, created_at: '2026-12-01T08:00:00Z', sent_at: null, edited: false })
  const thread = (id: string, t: string): Thread => ({ ...comment(id, t), status: 'open', replies: [comment('c-9', 'A reply with `code`')] })
  const noop = () => undefined

  it('draws a comment and a reply as markdown and keeps HTML in them as characters', () => {
    const h = wrap(<CommentsView threads={[thread('c-1', 'Use **bold** and <b>markup</b>')]} back={() => []} take={noop} onAdd={noop} onEdit={noop} onDelete={noop} onThread={noop} />)
    expect(h).toContain('<strong>bold</strong>')
    expect(h).toContain('&lt;b&gt;markup&lt;/b&gt;')
    expect(h).toContain('<code>code</code>')
  })

  it('draws the comments of the Send dialog as markdown', () => {
    const h = wrap(<SendPanelView home={{ id: 'reef-mate', label: 'reef', comments: 'on', unsent: 1 }} unsent={{ count: 1, pending: false, tasks: [{ task: 't-one', title: 'First task', comments: [{ id: 'c-1', thread: 'c-1', kind: 'thread', text: 'A **question**' }] }] }} loading={false} sending={false} onCancel={() => undefined} onSend={() => undefined} />)
    expect(h).toContain('<strong>question</strong>')
  })

  it('draws the description, the problem and the context of a task as markdown', () => {
    const task = { key: 'k', id: 'k', title: 'T', state: 'queued', tags: [], options: [], refs: { mrs: [], docs: [], chats: [], links: [] }, linked: { blockedBy: [], blocks: [], subItems: [] }, history: [], waiting: false, description: '## Plan\n\n- step **one**\n- step two <i>x</i>', problem: 'The *archive* grows', context: 'See [notes](https://x.test/n)' } as unknown as Task
    const h = wrap(<TaskDetail task={task} place={{ index: 1, total: 1 }} sheet={false} onClose={() => undefined} onLinked={() => undefined} />)
    expect(h).toMatch(/Description/)
    expect(h).toContain('<h6')
    expect(h).toContain('<strong>one</strong>')
    expect(h).toContain('&lt;i&gt;x&lt;/i&gt;')
    expect(h).toContain('<em>archive</em>')
    expect(h).toContain('href="https://x.test/n"')
  })

  it('shows no Description section for a task without a description', () => {
    const task = { key: 'k', id: 'k', title: 'T', state: 'queued', tags: [], options: [], refs: { mrs: [], docs: [], chats: [], links: [] }, linked: { blockedBy: [], blocks: [], subItems: [] }, history: [], waiting: false } as unknown as Task
    expect(wrap(<TaskDetail task={task} place={{ index: 1, total: 1 }} sheet={false} onClose={() => undefined} onLinked={() => undefined} />)).not.toMatch(/Description/)
  })
})
