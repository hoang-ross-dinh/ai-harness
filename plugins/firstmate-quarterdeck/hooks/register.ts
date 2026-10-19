// quarterdeck: live, read-only view of firstmate, second mates and workers. Active only with FM_QUARTERDECK=1.
import type { On, RenderElement } from 'claude-code'
import type { SettingsUi } from './types.js'
import { quarterdeck } from './view/draw.js'
import { dockRows } from './view/dock.js'
import { LEGEND_PANE, SETTINGS_PANE, settingsPane } from './view/settings-pane.js'
import { legendPane } from './view/legend.js'
import { themeOf } from './view/theme.js'
import { COLUMNS, MIN_COLS, noHome, READING, WRAP } from './view/text.js'
import { fit } from './view/width.js'
import { blinkMs, speedMs } from './view/blink.js'
import { live, sample } from './app/blinker.js'
import { session } from './app/session.js'
import { PANE } from './app/panes.js'
import { runDemo, runQuarterdeck, runSettings } from './app/commands.js'
import { paint, planOf } from './app/flights.js'
import { boxRows } from './model/box.js'
import { moveRing } from './app/settings-table.js'
import { loadSetting, backFromLegend, choose, openLegend, restartSample } from './app/settings.js'
import { findHome, stopPolling } from './app/poll.js'
import { Flight } from './view/anim.js'

// The width the pane draws to: the body width the host reports, at least MIN_COLS and with no upper limit. COLUMNS (50) is
// only the width asked at open.
const bodyCols = (e: { props?: { bodyColumns?: number } }) => {
  const w = Math.floor(e.props?.bodyColumns ?? NaN)
  return Number.isFinite(w) ? Math.max(MIN_COLS, w) : COLUMNS
}

export function register(on: On) {
  // Activation gate: set once per session from FM_QUARTERDECK; every other hook checks it first.
  let active = false

  on('session.start', async ($, e, next) => {
    stopPolling()
    active = (await $.env.get('FM_QUARTERDECK')) === '1'
    if (!active) return next(e)
    session.mode = (await $.store.get('mode')) === 'cap' ? 'cap' : 'collapse'
    session.saved.preset = await loadSetting($, 'preset')
    sample.stop()
    session.theme = themeOf(session.saved.preset)
    session.saved.blink = await loadSetting($, 'blink')
    session.saved.speed = await loadSetting($, 'speed')
    session.saved.style = await loadSetting($, 'style')
    live.setMs(blinkMs(session.saved.blink), speedMs(session.saved.speed))
    // One warning per session when the on switch is set in a directory that is no firstmate home (not on stdout: it would
    // break the screen). The live pane then shows the same text as its one line.
    session.root = await findHome($)
    if (!session.root) $.ui.toast(noHome(session.dir))
    session.saved.refresh = await loadSetting($, 'refresh')
    session.saved.time = await loadSetting($, 'time')
    session.saved.box = await loadSetting($, 'box')
    await $.command.register({ name: 'quarterdeck', description: 'Open or close the quarterdeck', immediate: true })
    await $.command.register({ name: 'quarterdeck-demo', description: 'Open or close the quarterdeck demo (invented crew)', immediate: true })
    await $.command.register({ name: 'quarterdeck-settings', description: 'Open the quarterdeck settings: /quarterdeck-settings [preset]', immediate: true })
    return next(e)
  })

  on('command.run', { command: 'quarterdeck' }, async ($, e, next) => {
    if (!active) return next(e)
    return runQuarterdeck($, e)
  })

  on('command.run', { command: 'quarterdeck-demo' }, async ($, e, next) => {
    if (!active) return next(e)
    return runDemo($, e)
  })

  on('command.run', { command: 'quarterdeck-settings' }, async ($, e, next) => {
    if (!active) return next(e)
    return runSettings($, e)
  })

  // The ring moves onto a choice: the sample follows it. A row the ring leaves without Enter goes back to its saved value
  // (and the sample with it). The ring walks every choice of every row with the arrows and Tab alike.
  on('ui.focus', { requestId: SETTINGS_PANE }, async ($, e, next) => {
    // `element` is the key of the element taking the ring; the test harness hands a `$.ui.focus` call over as `key`.
    const el = e.element ?? (e as { key?: string }).key ?? ''
    if (active) {
      session.picked = moveRing(session.saved, session.picked, el)
      session.focused = el
      $.ui.invalidate('ui.render')
      await restartSample($) // the sample blinks for the highlighted blink time, speed and style, the saved ones off their rows
    }
    return next(e)
  })

  on('ui.close', async ($, e, next) => {
    // Esc on the legend (a close by the person): the settings pane comes back (backFromLegend)
    if (active && e.id === LEGEND_PANE && e.origin?.kind === 'person') {
      const closing = next(e)
      await backFromLegend($, closing)
      return closing
    }
    if (active && e.id === SETTINGS_PANE) sample.stop() // Escape or a close from outside: the sample blink ends with its pane
    if (!active || e.id !== PANE) return next(e)
    try {
      return await next(e)
    } finally {
      stopPolling()
    }
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (active && e.requestId === SETTINGS_PANE) {
      const cols = bodyCols(e)
      return settingsPane($.ui.resolve(e) as unknown as SettingsUi, { saved: session.saved.preset, picked: session.picked.preset, blink: session.saved.blink, pickedBlink: session.picked.blink, speed: session.saved.speed, pickedSpeed: session.picked.speed, style: session.saved.style, pickedStyle: session.picked.style, refresh: session.saved.refresh, time: session.saved.time, pickedTime: session.picked.time, box: session.saved.box, reversed: (id) => sample.look(id, session.picked.style, themeOf(session.picked.preset)), focused: session.focused, cols, bodyRows: e.props?.scroll?.bodyRows, press: (name) => void choose($, 'preset', name), pressLegend: () => void openLegend($), pressBlink: (name) => void choose($, 'blink', name), pressSpeed: (name) => void choose($, 'speed', name), pressStyle: (name) => void choose($, 'style', name), pressRefresh: (name) => void choose($, 'refresh', name), pressTime: (name) => void choose($, 'time', name), pressBox: (name) => void choose($, 'box', name) }) as RenderElement
    }
    if (active && e.requestId === LEGEND_PANE) return legendPane($.ui.resolve(e) as unknown as SettingsUi, { theme: themeOf(session.saved.preset), cols: bodyCols(e), pressBack: () => void backFromLegend($, $.ui.close({ id: LEGEND_PANE })) }) as RenderElement
    if (!active || e.requestId !== PANE) return next(e)
    const ui = $.ui.resolve(e) as unknown as SettingsUi
    const line = (text: string, dim?: boolean) => ui.Text({ wrap: WRAP, dimColor: dim, children: [text] }) as RenderElement
    if (!session.demo && !session.root) return line(fit(noHome(session.dir), bodyCols(e)))
    if (!session.shown) return line(READING, true)
    if (!session.shown.crew) return line(session.shown.error)
    // Draw to the body width the host reports, so no line depends on the host's cut.
    const cols = bodyCols(e)
    const rows = e.props?.placement === 'dock' ? dockRows(e.props.scroll?.bodyRows) : undefined // only a docked pane has a height to fill: an inline pane asks the host for INLINE_ROWS rows at open and draws no blank row
    if (cols !== session.paneCols || rows !== session.paneRows) {
      session.paneCols = cols
      session.paneRows = rows
      session.lastPlan = planOf(session.shown.crew, session.shown.now, session.shown.mode)
      session.flights = session.flights.map((f) => f.follow(session.lastPlan!)).filter((f): f is Flight => f !== null)
    }
    return quarterdeck(ui, { ...session.shown, paint, cols, rows, box: boxRows(session.saved.box), theme: session.theme, time: session.saved.time, reversed: (id) => live.look(id, session.saved.style, session.theme) }) as RenderElement
  })
}
