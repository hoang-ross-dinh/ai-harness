// quarterdeck commands: the bodies of the three slash commands. register.ts checks the on switch and calls them.
import type { EngineInterface as Host, CommandRunInput } from 'claude-code'
import { PRESET_NAMES, PRESETS, presetName } from '../view/theme.js'
import { PRESET_KEY, LEGEND_PANE, SETTINGS_PANE } from '../view/settings-pane.js'
import { COLUMNS } from '../view/text.js'
import { PANE, paneIsUp, paneUp } from './panes.js'
import { sample } from './blinker.js'
import { findHome, playDemo, startPolling, stopPolling } from './poll.js'
import { applyColours, applyMode, openSettings, restartSample } from './settings.js'
import { session } from './session.js'

// /quarterdeck: toggle the live pane, or set the layout mode.
export async function runQuarterdeck($: Host, e: CommandRunInput) {
  const arg = e.args.trim()
  if ((arg === 'cap' || arg === 'collapse') && session.demo && (await paneIsUp($))) return { text: 'quarterdeck: the demo is running, close it first' }
  if (arg === 'cap' || arg === 'collapse') {
    await $.store.set('mode', arg)
    applyMode($, arg)
    return { text: arg === 'cap' ? 'quarterdeck: cap mode, 2 workers per deck' : 'quarterdeck: collapse mode, quiet decks on one line' }
  }
  if (arg) return { text: 'usage: /quarterdeck [cap|collapse]' }
  if (await paneIsUp($)) {
    const wasDemo = !!session.demo
    await $.ui.close({ id: PANE })
    if (!wasDemo) return {}
  }
  stopPolling() // a demo left by an Escape close must not draw into the live pane
  session.root = await findHome($)
  await $.ui.open({ id: PANE, title: 'Quarterdeck', closeOnEscape: true, columns: COLUMNS })
  await startPolling($)
  return {}
}

// /quarterdeck-demo: toggle the demo pane.
export async function runDemo($: Host, e: CommandRunInput) {
  if (await paneIsUp($)) {
    const wasDemo = session.demo
    await $.ui.close({ id: PANE }) // the ui.close hook stops the demo or the live poll
    if (wasDemo) return {}
  }
  stopPolling()
  await $.ui.open({ id: PANE, title: 'Quarterdeck demo', closeOnEscape: true, columns: COLUMNS })
  await playDemo($)
  return {}
}

// /quarterdeck-settings: set a preset by name, or toggle the settings pane.
export async function runSettings($: Host, e: CommandRunInput) {
  const arg = e.args.trim()
  if (arg) {
    const name = presetName(arg)
    if (!name) return { text: 'usage: /quarterdeck-settings [' + PRESET_NAMES.join('|') + ']' }
    await $.store.set('colours', name)
    applyColours($, name)
    return { text: 'quarterdeck: colours set to ' + PRESETS[name]!.label }
  }
  const [legendUp, settingsUp] = [await paneUp($, LEGEND_PANE), await paneUp($, SETTINGS_PANE)]
  if (legendUp || settingsUp) {
    sample.stop()
    if (legendUp) await $.ui.close({ id: LEGEND_PANE }) // a close by the plugin: the settings pane does not come back
    if (settingsUp) await $.ui.close({ id: SETTINGS_PANE })
    return {}
  }
  session.picked.preset = session.saved.preset
  session.picked.blink = session.saved.blink
  session.picked.speed = session.saved.speed
  session.picked.style = session.saved.style
  session.focused = PRESET_KEY + session.saved.preset // the saved preset holds the ring at the opening
  await openSettings($)
  await restartSample($)
  return {}
}
