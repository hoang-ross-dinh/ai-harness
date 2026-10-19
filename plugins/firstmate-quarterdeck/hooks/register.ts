// quarterdeck: live, read-only view of firstmate, second mates and workers. Active only with FM_QUARTERDECK=1.
import type { On, RenderElement } from 'claude-code'
import type { SettingsUi } from './types.js'
import { quarterdeck } from './view/draw.js'
import { DEFAULT_REFRESH, refreshName } from './model/refresh.js'
import { BLINK_KEY, LEGEND_PANE, PRESET_KEY, SETTINGS_PANE, settingsPane, SPEED_KEY, STYLE_KEY } from './view/settings-pane.js'
import { legendPane } from './view/legend.js'
import { DEFAULT_PRESET, presetName, themeOf } from './view/theme.js'
import { COLUMNS, MIN_COLS, noHome, READING, WRAP } from './view/text.js'
import { fit } from './view/width.js'
import { plan } from './view/plan.js'
import { DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, blinkMs, blinkName, speedMs, speedName, styleName } from './view/blink.js'
import { live, sample } from './app/blinker.js'
import { session } from './app/session.js'
import { PANE } from './app/panes.js'
import { runDemo, runQuarterdeck, runSettings } from './app/commands.js'
import { paint } from './app/flights.js'
import { backFromLegend, choose, chooseBlink, chooseRefresh, chooseSpeed, chooseStyle, openLegend, restartSample } from './app/settings.js'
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
    session.saved.preset = presetName(await $.store.get('colours')) ?? DEFAULT_PRESET
    sample.stop()
    session.theme = themeOf(session.saved.preset)
    session.saved.blink = blinkName(await $.store.get('blink')) ?? DEFAULT_BLINK
    session.saved.speed = speedName(await $.store.get('blinkSpeed')) ?? DEFAULT_SPEED // a store of an older round has neither key
    session.saved.style = styleName(await $.store.get('blinkStyle')) ?? DEFAULT_STYLE
    live.setMs(blinkMs(session.saved.blink), speedMs(session.saved.speed))
    // One warning per session when the on switch is set in a directory that is no firstmate home (not on stdout: it would
    // break the screen). The live pane then shows the same text as its one line.
    session.root = await findHome($)
    if (!session.root) $.ui.toast(noHome(session.dir))
    session.saved.refresh = refreshName(await $.store.get('refresh')) ?? DEFAULT_REFRESH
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
      const is = (prefix: string) => el.startsWith(prefix)
      if (!is(PRESET_KEY)) session.picked.preset = session.saved.preset
      if (!is(BLINK_KEY)) session.picked.blink = session.saved.blink
      if (!is(SPEED_KEY)) session.picked.speed = session.saved.speed
      if (!is(STYLE_KEY)) session.picked.style = session.saved.style
      if (is(PRESET_KEY)) session.picked.preset = presetName(el.slice(PRESET_KEY.length)) ?? session.picked.preset
      if (is(BLINK_KEY)) session.picked.blink = blinkName(el.slice(BLINK_KEY.length)) ?? session.picked.blink
      if (is(SPEED_KEY)) session.picked.speed = speedName(el.slice(SPEED_KEY.length)) ?? session.picked.speed
      if (is(STYLE_KEY)) session.picked.style = styleName(el.slice(STYLE_KEY.length)) ?? session.picked.style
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
      return settingsPane($.ui.resolve(e) as unknown as SettingsUi, { saved: session.saved.preset, picked: session.picked.preset, blink: session.saved.blink, pickedBlink: session.picked.blink, speed: session.saved.speed, pickedSpeed: session.picked.speed, style: session.saved.style, pickedStyle: session.picked.style, refresh: session.saved.refresh, reversed: (id) => sample.look(id, session.picked.style, themeOf(session.picked.preset)), focused: session.focused, cols, bodyRows: e.props?.scroll?.bodyRows, press: (name) => void choose($, name), pressLegend: () => void openLegend($), pressBlink: (name) => void chooseBlink($, name), pressSpeed: (name) => void chooseSpeed($, name), pressStyle: (name) => void chooseStyle($, name), pressRefresh: (name) => void chooseRefresh($, name) }) as RenderElement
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
    if (cols !== session.paneCols) {
      session.paneCols = cols
      session.lastPlan = plan(session.shown.crew, { mode: session.shown.mode, now: session.shown.now, cols })
      session.flights = session.flights.map((f) => f.follow(session.lastPlan!)).filter((f): f is Flight => f !== null)
    }
    return quarterdeck(ui, { ...session.shown, paint, cols, theme: session.theme, reversed: (id) => live.look(id, session.saved.style, session.theme) }) as RenderElement
  })
}
