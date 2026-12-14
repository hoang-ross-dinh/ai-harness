import { describe, expect, it } from 'vitest'
import { loadConfig, parseConfig } from '../server/config.js'

const good = { hostLabel: 'test-box', port: 4000, allowlist: ['captain-login'], homes: ['/fixture-root/homes/main'] }

describe('config', () => {
  it('accepts a complete config', () => {
    expect(parseConfig(good)).toEqual(good)
  })
  it.each([
    ['empty allowlist', { ...good, allowlist: [] }],
    ['missing allowlist', { ...good, allowlist: undefined }],
    ['blank allowlist entry', { ...good, allowlist: [' '] }],
    ['placeholder login', { ...good, allowlist: ['<login>'] }],
    ['placeholder port', { ...good, port: '<port>' }],
    ['port out of range', { ...good, port: 70000 }],
    ['missing homes', { ...good, homes: undefined }],
  ])('rejects %s', (_name, bad) => {
    expect(() => parseConfig(bad)).toThrow(/config:/)
  })
  it('names the example file when the local config is missing', () => {
    expect(() => loadConfig('/nonexistent/bridge.config.json')).toThrow(/bridge\.config\.example\.json/)
  })
})
