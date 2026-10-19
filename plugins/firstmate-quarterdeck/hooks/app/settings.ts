// quarterdeck settings: what a press in the settings pane and in the legend pane does. A choice is saved and applied and the
// pane closes. The legend opens in a pane of its own and Esc on it brings the settings pane back.
import type { EngineInterface as Host } from 'claude-code'
import type { Mode } from '../types.js'
import { LEGEND_KEY, LEGEND_PANE, LEGEND_ROWS, PICKER_ROWS, SETTINGS_PANE } from '../view/settings-pane.js'
import type { Flight } from '../view/anim.js'
import { SAMPLE_RECEIVER } from '../view/sample.js'
import { themeOf } from '../view/theme.js'
import { COLUMNS } from '../view/text.js'
import { blinkMs, speedMs } from '../view/blink.js'
import { arrive, live, sample } from './blinker.js'
import { planOf, stopFlights } from './flights.js'
import { session, type Saved } from './session.js'
import { SETTINGS, type SettingKey } from './settings-table.js'

// A setting from the store: the name it holds, or the fallback when it holds none that is valid.
export async function loadSetting<K extends SettingKey>($: Host, key: K) {
  const { store, parse, fallback } = SETTINGS[key]
  return (parse(await $.store.get(store)) ?? fallback) as Saved[K]
}

// A new mode redraws at once: flights belong to the old layout.
export function applyMode($: Host, next: Mode) {
  session.mode = next
  stopFlights()
  if (session.shown?.crew) {
    session.shown = { ...session.shown, mode: session.mode }
    session.lastPlan = planOf(session.shown.crew, session.shown.now, session.mode)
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

// What a saved choice changes in the running mod. A new preset redraws at once (applyColours). A new blink time or speed sets
// the blink timers of the live pane again. A new time format redraws at once. The style and the refresh interval are read where
// they are used.
function applySetting($: Host, key: SettingKey, name: string) {
  if (key === 'preset') return applyColours($, name)
  session.saved[key] = name as never
  if (key === 'blink' || key === 'speed') live.setMs(blinkMs(session.saved.blink), speedMs(session.saved.speed))
  if (key === 'time') $.ui.invalidate('ui.render')
  if (key === 'box') {
    // a new box height moves the cut of the map: the plan, and the flights with it, follow at once
    if (session.shown?.crew) {
      session.lastPlan = planOf(session.shown.crew, session.shown.now, session.shown.mode)
      session.flights = session.flights.map((f) => f.follow(session.lastPlan!)).filter((f): f is Flight => f !== null)
    }
    $.ui.invalidate('ui.render')
  }
}

// Enter on a choice of any row: save it, apply it and close the pane. A failed write leaves the pane open and the old value in
// force. The mod writes only the saved choices.
export async function choose($: Host, key: SettingKey, name: string) {
  try {
    await $.store.set(SETTINGS[key].store, name)
    applySetting($, key, name)
    sample.stop()
    await $.ui.close({ id: SETTINGS_PANE })
  } catch {
    // a second Enter or a refused write: nothing more to do
  }
}
