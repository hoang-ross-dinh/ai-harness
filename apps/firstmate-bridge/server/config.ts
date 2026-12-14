import { readFileSync } from 'node:fs'

export interface BridgeConfig {
  hostLabel: string
  port: number
  allowlist: string[]
  homes: string[]
}

// `<box>`-style text is what the committed example holds. Refusing it makes a copied-but-unedited example fail loudly.
const isPlaceholder = (s: string) => /^<.*>$/.test(s)

const str = (v: unknown, name: string): string => {
  if (typeof v !== 'string' || v.trim() === '' || isPlaceholder(v)) throw new Error(`config: "${name}" must be a real value, not empty or a placeholder`)
  return v
}

// Throws on any invalid value. An empty or missing allowlist throws, so the server never starts open.
export function parseConfig(raw: unknown): BridgeConfig {
  if (typeof raw !== 'object' || raw === null) throw new Error('config: expected a JSON object')
  const r = raw as Record<string, unknown>
  const list = (name: string): string[] => {
    const v = r[name]
    if (!Array.isArray(v) || v.length === 0) throw new Error(`config: "${name}" must be a non-empty list`)
    return v.map((e, i) => str(e, `${name}[${i}]`))
  }
  // Port 0 means "any free port". Tests use it. A real deployment sets a fixed port.
  if (typeof r.port !== 'number' || !Number.isInteger(r.port) || r.port < 0 || r.port > 65535) throw new Error('config: "port" must be an integer from 0 to 65535')
  return { hostLabel: str(r.hostLabel, 'hostLabel'), port: r.port, allowlist: list('allowlist'), homes: list('homes') }
}

export function loadConfig(path: string): BridgeConfig {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    throw new Error(`config: cannot read ${path}. Copy bridge.config.example.json to bridge.config.json and fill it in.`)
  }
  return parseConfig(JSON.parse(text))
}
