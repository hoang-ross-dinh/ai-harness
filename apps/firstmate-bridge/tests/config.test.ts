import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadConfig, parseConfig } from '../server/config.js'

const good = { hostLabel: 'test-box', port: 4000, allowlist: ['captain-login'], homes: ['/fixture-root/homes/main'] }
const goodYaml = `hostLabel: test-box
port: 4000
allowlist:
  - captain-login
homes:
  - /fixture-root/homes/main
`
const dir = mkdtempSync(join(tmpdir(), 'bridge-config-'))
let n = 0
// Each call writes a fresh file, so tests never share state.
const write = (text: string) => {
  const p = join(dir, `c${n++}.yaml`)
  writeFileSync(p, text)
  return p
}

describe('parseConfig', () => {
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
    ['empty host label', { ...good, hostLabel: '' }],
    ['not a mapping', ['a']],
  ])('rejects %s', (_name, bad) => {
    expect(() => parseConfig(bad)).toThrow(/config:/)
  })
  it('names the file as the source of a bad value', () => {
    expect(() => parseConfig({ ...good, allowlist: [] })).toThrow(/"allowlist" \(config file\)/)
  })
})

describe('tailnetHost', () => {
  it('leaves tailnetHost unset by default', () => {
    expect(parseConfig(good)).not.toHaveProperty('tailnetHost')
  })
  it('accepts a host name and lowercases it', () => {
    expect(parseConfig({ ...good, tailnetHost: 'Box.Tailnet.Example.test' }).tailnetHost).toBe('box.tailnet.example.test')
  })
  it('reads tailnetHost from the file', () => {
    expect(loadConfig(['--config', write(goodYaml + 'tailnetHost: box.tailnet.example.test\n')]).tailnetHost).toBe('box.tailnet.example.test')
  })
  it.each([['empty', ''], ['placeholder', '<tailnet-host>'], ['number', 4], ['URL', 'https://box.tailnet.example.test'], ['name with port', 'box.example.test:4000'], ['name with path', 'box.example.test/x'], ['wildcard', '*.example.test']])('rejects a %s tailnetHost', (_name, v) => {
    expect(() => parseConfig({ ...good, tailnetHost: v })).toThrow(/"tailnetHost" \(config file\) must be/)
  })
})

describe('devLogin', () => {
  it('accepts a devLogin that matches an allowlist entry', () => {
    expect(parseConfig({ ...good, devLogin: 'captain-login' }).devLogin).toBe('captain-login')
  })
  it('leaves devLogin unset by default', () => {
    expect(parseConfig(good)).not.toHaveProperty('devLogin')
  })
  it.each([
    ['blank', ' '],
    ['empty', ''],
    ['placeholder', '<login>'],
    ['not a string', 5],
    ['null', null],
  ])('rejects a %s devLogin', (_name, v) => {
    expect(() => parseConfig({ ...good, devLogin: v })).toThrow(/"devLogin" \(config file\) must be a real value/)
  })
  it('rejects a devLogin outside the allowlist', () => {
    expect(() => parseConfig({ ...good, devLogin: 'viewer-a' })).toThrow(/"devLogin" \(config file\) must match an allowlist entry/)
  })
  it('reads devLogin from the file', () => {
    expect(loadConfig(['--config', write(goodYaml + 'devLogin: captain-login\n')]).devLogin).toBe('captain-login')
  })
  it('lets --dev-login override the file value', () => {
    const yaml = goodYaml.replace('  - captain-login\n', '  - captain-login\n  - viewer-a\n') + 'devLogin: captain-login\n'
    expect(loadConfig(['--config', write(yaml), '--dev-login', 'viewer-a']).devLogin).toBe('viewer-a')
  })
  it('rejects a --dev-login outside the allowlist and names the flag', () => {
    expect(() => loadConfig(['--config', write(goodYaml), '--dev-login', 'viewer-a'])).toThrow(/"devLogin" \(flag --dev-login\)/)
  })
  it.each([[''], ['<login>']])('rejects --dev-login %j and names the flag', (v) => {
    expect(() => loadConfig(['--config', write(goodYaml), '--dev-login', v])).toThrow(/"devLogin" \(flag --dev-login\)/)
  })
})

describe('loadConfig', () => {
  it('reads a YAML file named by --config', () => {
    expect(loadConfig(['--config', write(goodYaml)])).toEqual(good)
  })
  it('lets --port override the file value', () => {
    expect(loadConfig(['--config', write(goodYaml), '--port', '5000']).port).toBe(5000)
  })
  it('lets --host-label override the file value', () => {
    expect(loadConfig(['--config', write(goodYaml), '--host-label', 'other-box']).hostLabel).toBe('other-box')
  })
  it('lets a flag fix a placeholder in the file', () => {
    const yaml = goodYaml.replace('port: 4000', 'port: <port>')
    expect(() => loadConfig(['--config', write(yaml)])).toThrow(/"port" \(config file\)/)
    expect(loadConfig(['--config', write(yaml), '--port', '0']).port).toBe(0)
  })
  it.each([['abc'], ['70000'], ['80.5'], ['']])('rejects --port %j and names the flag', (v) => {
    expect(() => loadConfig(['--config', write(goodYaml), '--port', v])).toThrow(/"port" \(flag --port\)/)
  })
  it('rejects a negative --port', () => {
    // parseArgs itself refuses a value that starts with a dash, so the error comes from it.
    expect(() => loadConfig(['--config', write(goodYaml), '--port', '-1'])).toThrow(/config: .*--port/)
  })
  it.each([[''], ['<box>'], ['  ']])('rejects --host-label %j and names the flag', (v) => {
    expect(() => loadConfig(['--config', write(goodYaml), '--host-label', v])).toThrow(/"hostLabel" \(flag --host-label\)/)
  })
  it('rejects an unknown flag', () => {
    expect(() => loadConfig(['--config', write(goodYaml), '--nope'])).toThrow(/config:/)
  })
  it('names the example file when the config file is missing', () => {
    expect(() => loadConfig(['--config', join(dir, 'missing.yaml')])).toThrow(/bridge\.config\.example\.yaml/)
  })
  it('rejects malformed YAML and names the file', () => {
    const p = write('hostLabel: [unclosed\n')
    expect(() => loadConfig(['--config', p])).toThrow(/is not valid YAML/)
  })
  it('rejects an empty file and a list at the top level', () => {
    expect(() => loadConfig(['--config', write('')])).toThrow(/YAML mapping/)
    expect(() => loadConfig(['--config', write('- a\n- b\n')])).toThrow(/YAML mapping/)
  })
  it('rejects the unedited example file with a placeholder error', () => {
    const example = join(__dirname, '..', 'bridge.config.example.yaml')
    // The port is the first value checked, so a flag clears it and lets the next placeholder show.
    expect(() => loadConfig(['--config', example, '--port', '0'])).toThrow(/"hostLabel" \(config file\) must be a real value, not empty or a placeholder/)
  })
  it('keeps the example keys in step with the config shape', () => {
    const text = readFileSync(join(__dirname, '..', 'bridge.config.example.yaml'), 'utf8')
    for (const key of ['hostLabel', 'port', 'allowlist', 'homes']) expect(text).toContain(`${key}:`)
  })
})
