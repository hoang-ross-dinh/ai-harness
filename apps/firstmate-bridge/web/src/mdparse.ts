// A small markdown reader for ticket text and comments. It turns text into a tree of plain values and never into HTML.
// The renderer draws that tree as React elements, so a tag in the text shows as characters, and no link has a scheme other than the
// ones in `safeHref`. It reads the common subset only: headings, lists, quotes, fenced code, rules, emphasis, inline code and links.
// Text longer than `MARKDOWN_MAX` is not parsed, because the reader is quadratic in the worst case.

export type Inline =
  | string
  | { t: 'b' | 'i'; c: Inline[] }
  | { t: 'code'; text: string }
  | { t: 'a'; href: string; c: Inline[] }
  | { t: 'br' }

export type Block =
  | { t: 'p'; c: Inline[] }
  | { t: 'h'; level: number; c: Inline[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] }
  | { t: 'code'; text: string }
  | { t: 'quote'; blocks: Block[] }
  | { t: 'hr' }

export const MARKDOWN_MAX = 30_000
const MAX_DEPTH = 6

// Only web and mail links are drawn as links. `javascript:`, `data:`, `vbscript:` and a relative path are not.
export const safeHref = (href: string): string | undefined => (/^(https?:\/\/|mailto:)[^\s<>"'`]+$/i.test(href) ? href : undefined)

const SPECIAL = /[`[*\\h\n]/

export function parseInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = []
  let plain = ''
  const flush = () => {
    if (plain) out.push(plain)
    plain = ''
  }
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    const ch = rest[0]!
    if (ch === '\n') {
      flush()
      out.push({ t: 'br' })
      i += 1
      continue
    }
    if (ch === '\\' && rest.length > 1 && /[\\`*[\]()#>_-]/.test(rest[1]!)) {
      plain += rest[1]
      i += 2
      continue
    }
    let m: RegExpExecArray | null
    if (ch === '`' && (m = /^`([^`\n]+)`/.exec(rest))) {
      flush()
      out.push({ t: 'code', text: m[1]! })
      i += m[0].length
      continue
    }
    if (ch === '[' && depth < MAX_DEPTH && (m = /^\[([^\]\n]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/.exec(rest))) {
      flush()
      const href = safeHref(m[2]!)
      // The target may hold one level of parentheses, as in an address or in `javascript:alert(1)`. An unsafe target keeps its label as text.
      if (href) out.push({ t: 'a', href, c: parseInline(m[1]!, depth + 1) })
      else out.push(...parseInline(m[1]!, depth + 1))
      i += m[0].length
      continue
    }
    if (ch === '*' && depth < MAX_DEPTH) {
      if ((m = /^\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/.exec(rest))) {
        flush()
        out.push({ t: 'b', c: parseInline(m[1]!, depth + 1) })
        i += m[0].length
        continue
      }
      if ((m = /^\*(?=[^\s*])([^*\n]+?)(?<=\S)\*/.exec(rest))) {
        flush()
        out.push({ t: 'i', c: parseInline(m[1]!, depth + 1) })
        i += m[0].length
        continue
      }
    }
    if (ch === 'h' && /^https?:\/\//i.test(rest) && (m = /^https?:\/\/[^\s<>"'`]+/i.exec(rest)) && (i === 0 || /[\s(]/.test(text[i - 1]!))) {
      // A bare address ends before the punctuation of the sentence around it.
      const url = m[0].replace(/[).,;:!?]+$/, '')
      const href = safeHref(url)
      if (href) {
        flush()
        out.push({ t: 'a', href, c: [url] })
        i += url.length
        continue
      }
    }
    // Take the run of text up to the next character that may start markup.
    const next = rest.slice(1).search(SPECIAL)
    const end = next < 0 ? rest.length : next + 1
    plain += rest.slice(0, end)
    i += end
  }
  flush()
  return out
}

const FENCE = /^\s{0,3}(```|~~~)/
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/
const NUMBER = /^\s{0,3}\d{1,9}[.)]\s+(.*)$/
const QUOTE = /^\s{0,3}>\s?(.*)$/

export function parseBlocks(text: string, depth = 0): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let para: string[] = []
  const endPara = () => {
    if (para.length) blocks.push({ t: 'p', c: parseInline(para.join('\n')) })
    para = []
  }
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n]!
    const fence = FENCE.exec(line)
    if (fence) {
      endPara()
      const body: string[] = []
      // An unclosed fence runs to the end of the text.
      for (n += 1; n < lines.length && !lines[n]!.trimStart().startsWith(fence[1]!); n++) body.push(lines[n]!)
      blocks.push({ t: 'code', text: body.join('\n') })
      continue
    }
    if (!line.trim()) {
      endPara()
      continue
    }
    const heading = HEADING.exec(line)
    if (heading) {
      endPara()
      blocks.push({ t: 'h', level: heading[1]!.length, c: parseInline(heading[2]!) })
      continue
    }
    if (RULE.test(line)) {
      endPara()
      blocks.push({ t: 'hr' })
      continue
    }
    const first = BULLET.exec(line) ?? NUMBER.exec(line)
    if (first) {
      endPara()
      const ordered = !BULLET.test(line)
      const kind = ordered ? NUMBER : BULLET
      const items: string[] = []
      for (; n < lines.length; n++) {
        const item = kind.exec(lines[n]!)
        if (item) items.push(item[1]!)
        // A line that is indented and not an item continues the item before it.
        else if (/^\s{2,}\S/.test(lines[n]!) && items.length && !BULLET.test(lines[n]!) && !NUMBER.test(lines[n]!)) items[items.length - 1] += '\n' + lines[n]!.trim()
        else break
      }
      n -= 1
      blocks.push({ t: 'list', ordered, items: items.map((i) => parseInline(i)) })
      continue
    }
    if (QUOTE.test(line) && depth < MAX_DEPTH) {
      endPara()
      const body: string[] = []
      for (; n < lines.length && QUOTE.test(lines[n]!); n++) body.push(QUOTE.exec(lines[n]!)![1]!)
      n -= 1
      blocks.push({ t: 'quote', blocks: parseBlocks(body.join('\n'), depth + 1) })
      continue
    }
    para.push(line.trim())
  }
  endPara()
  return blocks
}

// A text over the size limit is one plain paragraph, so no regular expression runs on it.
export const parseMarkdown = (text: string): Block[] => (text.length > MARKDOWN_MAX ? [{ t: 'p', c: parseInlinePlain(text) }] : parseBlocks(text))

const parseInlinePlain = (text: string): Inline[] => text.split('\n').flatMap((l, n): Inline[] => (n ? [{ t: 'br' }, l] : [l]))
