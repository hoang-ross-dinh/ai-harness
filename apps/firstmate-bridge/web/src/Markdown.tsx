// Draws markdown text as React elements. The tree comes from `mdparse.ts`, which holds no HTML, and React escapes every string, so
// raw HTML in the text shows as characters. The raw-HTML escape hatch of React is not used here, and a test checks that. Show only: the edit and compose boxes keep
// the raw text, and the stored text stays raw.
import { Typography, theme } from 'antd'
import { Fragment, type ReactNode } from 'react'
import { parseMarkdown, type Block, type Inline } from './mdparse'
import { MONO } from './theme'

const inline = (nodes: Inline[]): ReactNode =>
  nodes.map((n, k) => {
    if (typeof n === 'string') return <Fragment key={k}>{n}</Fragment>
    switch (n.t) {
      case 'b':
        return <strong key={k}>{inline(n.c)}</strong>
      case 'i':
        return <em key={k}>{inline(n.c)}</em>
      case 'code':
        return <Typography.Text key={k} code>{n.text}</Typography.Text>
      case 'br':
        return <br key={k} />
      case 'a':
        return (
          <a key={k} href={n.href} target="_blank" rel="noopener noreferrer">
            {inline(n.c)}
          </a>
        )
    }
  })

function BlockView({ b, gap }: { b: Block; gap: number }) {
  const { token } = theme.useToken()
  const margin = { margin: `0 0 ${gap}px` }
  switch (b.t) {
    case 'p':
      return <p style={margin}>{inline(b.c)}</p>
    case 'h':
      // h6 for every level, because the modal already owns the levels above it. The size still follows the level.
      return (
        <h6 style={{ ...margin, fontSize: b.level <= 2 ? 15 : 13, fontWeight: 600 }}>{inline(b.c)}</h6>
      )
    case 'list': {
      const List = b.ordered ? 'ol' : 'ul'
      return (
        <List style={{ ...margin, paddingInlineStart: 22 }}>
          {b.items.map((i, k) => (
            <li key={k}>{inline(i)}</li>
          ))}
        </List>
      )
    }
    case 'code':
      return (
        <pre style={{ ...margin, padding: '8px 10px', background: token.colorFillTertiary, borderRadius: 6, overflowX: 'auto', fontFamily: MONO, fontSize: 12 }}>
          <code>{b.text}</code>
        </pre>
      )
    case 'quote':
      return (
        <blockquote style={{ ...margin, paddingInlineStart: 12, borderInlineStart: `3px solid ${token.colorBorder}`, color: token.colorTextSecondary }}>
          {b.blocks.map((q, k) => (
            <BlockView key={k} b={q} gap={4} />
          ))}
        </blockquote>
      )
    case 'hr':
      return <hr style={{ ...margin, border: 0, borderTop: `1px solid ${token.colorBorderSecondary}` }} />
  }
}

// `inline` keeps the text beside a prefix, such as "Reply:" in the Send dialog.
export function Markdown({ text, gap = 8, inline: beside = false }: { text: string; gap?: number; inline?: boolean }) {
  const blocks = parseMarkdown(text)
  return (
    <div data-markdown style={{ overflowWrap: 'anywhere', lineHeight: 1.5, ...(beside ? { display: 'inline-block', verticalAlign: 'top' } : {}) }}>
      {blocks.map((b, k) => (
        <BlockView key={k} b={b} gap={k === blocks.length - 1 ? 0 : gap} />
      ))}
    </div>
  )
}
