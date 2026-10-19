// quarterdeck settings: what a press in the settings pane and in the legend pane does. A choice is saved and applied and the
// pane closes. The legend opens in a pane of its own and Esc on it brings the settings pane back.
import type { EngineInterface as Host } from 'claude-code'
import type { BlinkStyle, Mode } from '../types.js'
import { plan } from '../view/plan.js'
import { LEGEND_KEY, LEGEND_PANE, LEGEND_ROWS, PICKER_ROWS, SETTINGS_PANE } from '../view/settings-pane.js'
import { SAMPLE_RECEIVER } from '../view/sample.js'
import { themeOf } from '../view/theme.js'
import { COLUMNS } from '../view/text.js'
import { blinkMs, speedMs } from '../view/blink.js'
import { arrive, live, sample } from './blinker.js'
import { stopFlights } from './flights.js'
import { session, type Saved } from './session.js'
import { SETTINGS, type SettingKey } from './settings-table.js'

// A new mode redraws at once: flights belong to the old layout.
// A setting from the store: the name it holds, or the fallback when it holds none that is valid.
export async function loadSetting<K extends SettingKey>($: Host, key: K) {
  const { store, parse, fallback } = SETTINGS[key]
  return (parse(await $.store.get(store)) ?? fallback) as Saved[K]
}

export function applyMode($: Host, next: Mode) {
  session.mode = next
  stopFlights()
  if (session.shown?.crew) {
    session.shown = { ...session.shown, mode: session.mode }
    session.lastPlan = plan(session.shown.crew, { mode: session.mode, now: session.shown.now, cols: session.paneCols })
  }
  $.ui.invalidate('ui.render')
}

// A new preset redraws at once: the live flights take its colours, and the next drawing paints the lanes in it.
export function applyColours($: Host, name: string) {
  session.saved.preset = name
  session.theme = themeOf(name)
  session.flights = session.flights.map((f) => f.recolour(session.theme))
  $.ui.invalidate('ui.render')
}

// The sample of the settings pane blinks its receiver for the highlighted blink time, at the opening and at each move
// of the ring onto a blink choice.
export async function restartSample($: Host) {
  sample.setMs(blinkMs(session.picked.blink), speedMs(session.picked.speed))
  await arrive($, sample, SAMPLE_RECEIVER, 'down') // the sample name gets an instruction
}

// Enter on a blink time: save it, apply it and close the pane, like a preset.
export async function chooseBlink($: Host, name: string) {
  try {
    await $.store.set('blink', name)
    session.saved.blink = name
    live.setMs(blinkMs(name), speedMs(session.saved.speed))
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

// Enter on a blink speed or style: save it, apply it and close the pane, like the blink time.
export async function chooseSpeed($: Host, name: string) {
  try {
    await $.store.set('blinkSpeed', name)
    session.saved.speed = name
    live.setMs(blinkMs(session.saved.blink), speedMs(name))
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

export async function chooseStyle($: Host, name: string) {
  try {
    await $.store.set('blinkStyle', name)
    session.saved.style = name as BlinkStyle
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

// Enter on a refresh interval: save it and close the pane. The poll timer takes it at its next refresh.
export async function chooseRefresh($: Host, name: string) {
  try {
    await $.store.set('refresh', name)
    session.saved.refresh = name
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}

// Enter on the Legend… button: the legend opens in a pane of its own and the settings pane closes. The close and the open are
// started together, with no await before either: the open then answers the person's press (placed at any width), and the
// new pane gets the keyboard because the old one no longer holds it (checked live: opened after the close was awaited, the
// legend was placed but had no keyboard). Esc on the legend brings the settings pane back (see the ui.close hook).
export async function openLegend($: Host) {
  sample.stop()
  try {
    const [, opened] = await Promise.all([$.ui.close({ id: SETTINGS_PANE }), $.ui.open({ id: LEGEND_PANE, title: 'Quarterdeck legend', focus: true, closeOnEscape: true, rows: LEGEND_ROWS, columns: COLUMNS })])
    // IF the host does not place the legend, THEN no pane is left hidden: it is closed and the settings pane comes back.
    if (!opened?.isPlaced) {
      await $.ui.close({ id: LEGEND_PANE })
      if ((await openSettings($)).isPlaced) await restartSample($)
    }
  } catch {
    // a refused open or close: nothing more to do
  }
}

// Back from the legend, by Esc or by the Back button: the settings pane opens with the ring on Legend…, started in the same tick
// as the close of the legend (`closing`, a promise). The host places an open that answers a press at any width and one that
// answers Esc only from 110 columns (checked live), so IF the pane is not placed, THEN it is closed again: the person is left
// with no pane and no hidden one. Exported for the test.
export async function backFromLegend($: Host, closing: Promise<unknown>) {
  session.focused = LEGEND_KEY
  const opening = openSettings($)
  closing.catch(() => {}) // a refused close is seen below, and must not be an unhandled rejection when the open fails first
  try {
    const opened = await opening
    await closing
    if (opened.isPlaced) await restartSample($)
    else await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a refused open or close: nothing more to do
  }
}

export function openSettings($: Host) {
  return $.ui.open({ id: SETTINGS_PANE, title: 'Quarterdeck settings', focus: true, closeOnEscape: true, rows: PICKER_ROWS, columns: COLUMNS })
}

// Enter on a preset: save it, apply it and close the picker. This is the mod's only write, and it writes the choice only.
export async function choose($: Host, name: string) {
  try {
    await $.store.set('colours', name) // a failed write leaves the picker open and the old preset in force
    applyColours($, name)
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}
