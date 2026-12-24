import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { parse as parseYaml } from 'yaml'

export interface BridgeConfig {
  hostLabel: string
  port: number
  allowlist: string[]
  homes: string[]
  // Set only for local viewing in a plain browser. Absent in a normal deployment.
  devLogin?: string
  // The host name that Tailscale Serve forwards in `Host`, such as box.tailnet.example.test. Lowercase. Without it only a loopback Host is served.
  tailnetHost?: string
  // The prefix of a Jira link, such as https://jira.example.test/browse/. It comes from this file only, never from a request.
  jiraBase?: string
}

// `<box>`-style text is what the committed example holds. Refusing it makes a copied-but-unedited example fail loudly.
const isPlaceholder = (s: string) => /^<.*>$/.test(s)

// Names the flag when an override supplied the value, so the operator knows which input to fix.
export type Sources = Record<string, string>
const where = (name: string, from: Sources) => `"${name}" (${from[name] ?? 'config file'})`

const str = (v: unknown, name: string, from: Sources): string => {
  if (typeof v !== 'string' || v.trim() === '' || isPlaceholder(v)) throw new Error(`config: ${where(name, from)} must be a real value, not empty or a placeholder`)
  return v
}

// Throws on any invalid value. An empty or missing allowlist throws, so the server never starts open.
export function parseConfig(raw: unknown, from: Sources = {}): BridgeConfig {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('config: expected a YAML mapping of keys to values')
  const r = raw as Record<string, unknown>
  const list = (name: string): string[] => {
    const v = r[name]
    if (!Array.isArray(v) || v.length === 0) throw new Error(`config: ${where(name, from)} must be a non-empty list`)
    return v.map((e, i) => str(e, `${name}[${i}]`, from))
  }
  // Port 0 means "any free port". Tests use it. A real deployment sets a fixed port.
  if (typeof r.port !== 'number' || !Number.isInteger(r.port) || r.port < 0 || r.port > 65535) throw new Error(`config: ${where('port', from)} must be an integer from 0 to 65535`)
  const config: BridgeConfig = { hostLabel: str(r.hostLabel, 'hostLabel', from), port: r.port, allowlist: list('allowlist'), homes: list('homes') }
  if (r.devLogin !== undefined) {
    config.devLogin = str(r.devLogin, 'devLogin', from)
    // A login outside the allowlist would open the gate to someone the operator never named.
    if (!config.allowlist.includes(config.devLogin)) throw new Error(`config: ${where('devLogin', from)} must match an allowlist entry`)
  }
  if (r.tailnetHost !== undefined) {
    // A bare name only: a scheme, port, path or wildcard would never equal the `Host` name and would silently lock the proxy out.
    config.tailnetHost = str(r.tailnetHost, 'tailnetHost', from).toLowerCase()
    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(config.tailnetHost)) throw new Error(`config: ${where('tailnetHost', from)} must be a host name without scheme, port or path`)
  }
  if (r.jiraBase !== undefined) {
    config.jiraBase = str(r.jiraBase, 'jiraBase', from)
    // The Tasks page puts a key after this prefix and opens it in a new tab, so only a plain https prefix is taken.
    if (!/^https:\/\/[^\s"'<>]+$/.test(config.jiraBase)) throw new Error(`config: ${where('jiraBase', from)} must be an https:// URL prefix`)
  }
  return config
}

const DEFAULT_PATH = 'bridge.config.yaml'

// Flags override single file values. Overrides apply before validation, so a bad flag fails the same checks as a bad file value.
export function loadConfig(argv: string[]): BridgeConfig {
  let flags
  try {
    flags = parseArgs({ args: argv, options: { config: { type: 'string' }, port: { type: 'string' }, 'host-label': { type: 'string' }, 'dev-login': { type: 'string' } }, strict: true }).values
  } catch (e) {
    throw new Error(`config: ${e instanceof Error ? e.message : e}`)
  }
  const path = resolve(flags.config ?? DEFAULT_PATH)
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    throw new Error(`config: cannot read ${path}. Copy bridge.config.example.yaml to bridge.config.yaml and fill it in, or pass --config <path>.`)
  }
  let raw: unknown
  try {
    raw = parseYaml(text)
  } catch (e) {
    throw new Error(`config: ${path} is not valid YAML: ${e instanceof Error ? e.message : e}`)
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`config: ${path} must hold a YAML mapping of keys to values`)
  const merged: Record<string, unknown> = { ...raw }
  const from: Sources = {}
  if (flags.port !== undefined) {
    // A non-numeric flag stays a string so the port check rejects it and names the flag.
    merged.port = /^\d+$/.test(flags.port) ? Number(flags.port) : flags.port
    from.port = 'flag --port'
  }
  if (flags['host-label'] !== undefined) {
    merged.hostLabel = flags['host-label']
    from.hostLabel = 'flag --host-label'
  }
  if (flags['dev-login'] !== undefined) {
    merged.devLogin = flags['dev-login']
    from.devLogin = 'flag --dev-login'
  }
  return parseConfig(merged, from)
}
