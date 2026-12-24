import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, symlinkSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const configText = 'hostLabel: test-box\nport: 4455\nallowlist:\n  - captain-login\nhomes:\n  - /fixture-root/homes/main\n'

// A sandbox per test: a copy of the script and template in a fake app dir, a fake HOME, and stub launchctl, plutil
// and yarn on PATH. The real launchd is never touched.
function sandbox() {
  // realpath: the script resolves its own folder with pwd -P, and macOS tmp is a symlink.
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bridge-service-')))
  const app = join(root, 'app')
  const stubs = join(root, 'stubs')
  const home = join(root, 'home')
  for (const d of [join(app, 'bin'), join(app, 'launchd'), join(app, 'dist/server/server'), stubs, home]) mkdirSync(d, { recursive: true })
  copyFileSync(join(appDir, 'bin/fm-bridge-macos'), join(app, 'bin/fm-bridge-macos'))
  chmodSync(join(app, 'bin/fm-bridge-macos'), 0o755)
  // The shipped symlink: the plist runs it, so macOS lists the item as fm-bridge.
  symlinkSync('fm-bridge-macos', join(app, 'bin/fm-bridge'))
  copyFileSync(join(appDir, 'launchd/local.firstmate-bridge.plist.template'), join(app, 'launchd/local.firstmate-bridge.plist.template'))
  writeFileSync(join(app, 'dist/server/server/main.js'), '')
  const config = join(root, 'test.config.yaml')
  writeFileSync(config, configText)
  const calls = join(root, 'calls.log')
  const stub = (name: string, body: string) => {
    writeFileSync(join(stubs, name), `#!/bin/bash\n${body}\n`)
    chmodSync(join(stubs, name), 0o755)
  }
  // `print` succeeds only between a bootstrap and a bootout, like the real job state.
  stub('launchctl', `echo "launchctl $*" >> '${calls}'
case "$1" in
  print) [ -f '${root}/loaded' ] && echo '	state = running' && exit 0; exit 113 ;;
  bootstrap) touch '${root}/loaded' ;;
  bootout) rm -f '${root}/loaded' ;;
esac`)
  stub('plutil', 'exit 0')
  stub('yarn', `echo "yarn $*" >> '${calls}'`)
  const run = (args: string[], env: Record<string, string> = {}) =>
    spawnSync(join(app, 'bin/fm-bridge-macos'), args, {
      encoding: 'utf8',
      env: { PATH: `${stubs}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, FIRSTMATE_BRIDGE_LABEL: 'local.test-bridge', FIRSTMATE_BRIDGE_CONFIG: config, ...env },
    })
  const log = () => (existsSync(calls) ? readFileSync(calls, 'utf8') : '')
  return { root, app, home, config, run, log, plist: join(home, 'Library/LaunchAgents/local.test-bridge.plist') }
}

describe('fm-bridge-macos install', () => {
  it('writes a plist that runs the script, not yarn, then loads it and prints the loopback address', () => {
    const s = sandbox()
    const r = s.run(['install'])
    expect(r.status, r.stderr).toBe(0)
    const plist = readFileSync(s.plist, 'utf8')
    expect(plist).toContain(`<string>${s.app}/bin/fm-bridge</string>\n\t\t<string>start</string>`)
    expect(plist).not.toMatch(/__[A-Z_]+__/)
    expect(plist).not.toContain('<string>yarn</string>')
    expect(plist).toContain('<string>local.test-bridge</string>')
    expect(plist).toContain(`<string>${s.config}</string>`)
    // The service needs Homebrew tools on PATH: bd, jq and tmux.
    expect(plist).toMatch(/<key>PATH<\/key>\s*<string>[^<]*\/opt\/homebrew\/bin/)
    expect(s.log()).toContain(`launchctl bootstrap gui/${process.getuid?.()} ${s.plist}`)
    expect(r.stdout).toContain('address: http://127.0.0.1:4455')
  })

  it('is safe to run again: it replaces the loaded job and leaves the config as it was', () => {
    const s = sandbox()
    expect(s.run(['install']).status).toBe(0)
    const first = readFileSync(s.plist, 'utf8')
    expect(s.run(['install']).status).toBe(0)
    expect(readFileSync(s.plist, 'utf8')).toBe(first)
    expect(s.log()).toMatch(/bootout [^\n]*local\.test-bridge\n(launchctl print [^\n]*\n)*launchctl bootstrap/)
    expect(readFileSync(s.config, 'utf8')).toBe(configText)
  })

  it('stops before writing anything when the config is missing', () => {
    const s = sandbox()
    const r = s.run(['install'], { FIRSTMATE_BRIDGE_CONFIG: join(s.root, 'absent.yaml') })
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('bridge.config.example.yaml')
    expect(existsSync(s.plist)).toBe(false)
    expect(s.log()).not.toContain('bootstrap')
  })

  it('stops before writing anything when the build is missing', () => {
    const s = sandbox()
    rmSync(join(s.app, 'dist'), { recursive: true })
    const r = s.run(['install'])
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('yarn build')
    expect(existsSync(s.plist)).toBe(false)
  })
})

describe('fm-bridge-macos uninstall', () => {
  it('removes the agent and its plist only, never the config or the logs', () => {
    const s = sandbox()
    s.run(['install'])
    mkdirSync(join(s.home, 'Library/Logs/firstmate-bridge'), { recursive: true })
    writeFileSync(join(s.home, 'Library/Logs/firstmate-bridge/local.test-bridge.out.log'), 'kept')
    const r = s.run(['uninstall'])
    expect(r.status, r.stderr).toBe(0)
    expect(existsSync(s.plist)).toBe(false)
    expect(s.log()).toContain('launchctl bootout')
    expect(readFileSync(s.config, 'utf8')).toBe(configText)
    expect(readFileSync(join(s.home, 'Library/Logs/firstmate-bridge/local.test-bridge.out.log'), 'utf8')).toBe('kept')
  })

  it('succeeds when nothing is installed', () => {
    expect(sandbox().run(['uninstall']).status).toBe(0)
  })
})

describe('fm-bridge-macos status', () => {
  it('exits 1 before install and 0 after', () => {
    const s = sandbox()
    expect(s.run(['status']).status).toBe(1)
    s.run(['install'])
    const r = s.run(['status'])
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('loaded: yes')
    expect(r.stdout).toContain('address: http://127.0.0.1:4455')
  })
})

describe('fm-bridge-macos start', () => {
  it('fails with a message that names the missing node path, and does not start yarn', () => {
    const s = sandbox()
    const r = s.run(['start'], { FIRSTMATE_BRIDGE_NODE_DIR: join(s.root, 'gone-node/bin') })
    expect(r.status).toBe(1)
    expect(r.stderr).toContain(`node not found at ${join(s.root, 'gone-node/bin')}/node`)
    expect(s.log()).not.toContain('yarn')
  })

  it('fails with a message when the node folder is not recorded', () => {
    const r = sandbox().run(['start'])
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('FIRSTMATE_BRIDGE_NODE_DIR is not set')
  })

  it('runs yarn start with the config when node exists', () => {
    const s = sandbox()
    const r = s.run(['start'], { FIRSTMATE_BRIDGE_NODE_DIR: dirname(process.execPath) })
    expect(r.status, r.stderr).toBe(0)
    expect(s.log()).toContain(`yarn start --config ${s.config}`)
  })
})

// Real plutil exists only on macOS. The stubbed tests above cannot catch invalid XML in the template.
describe.runIf(process.platform === 'darwin')('plist template', () => {
  it('passes plutil -lint with the tokens filled', () => {
    const s = sandbox()
    const real = join(s.root, 'real')
    mkdirSync(real)
    const filled = readFileSync(join(appDir, 'launchd/local.firstmate-bridge.plist.template'), 'utf8').replace(/__[A-Z_]+__/g, '/x')
    writeFileSync(join(real, 'p.plist'), filled)
    const r = spawnSync('/usr/bin/plutil', ['-lint', join(real, 'p.plist')], { encoding: 'utf8' })
    expect(r.status, r.stdout + r.stderr).toBe(0)
  })
})
