// quarterdeck: live, read-only view of firstmate, second mates and workers. Active only with FM_QUARTERDECK=1.
import type { On, RenderElement } from 'claude-code'
import type { SettingsUi } from './types.js'
import { quarterdeck } from './view/draw.js'
import { DEFAULT_REFRESH, refreshName } from './model/refresh.js'
import { BLINK_KEY, LEGEND_PANE, PRESET_KEY, SETTINGS_PANE, settingsPane, SPEED_KEY, STYLE_KEY } from './view/settings-pane.js'
import { legendPane } from './view/legend.js'
import { DEFAULT_PRESET, PRESET_NAMES, PRESETS, presetName, themeOf } from './view/theme.js'
import { COLUMNS, MIN_COLS, noHome, READING } from './view/text.js'
import { fit } from './view/width.js'
import { plan } from './view/plan.js'
import { DEFAULT_BLINK, DEFAULT_SPEED, DEFAULT_STYLE, blinkMs, blinkName, speedMs, speedName, styleName } from './view/blink.js'
import { live, sample } from './app/blinker.js'
import { session } from './app/session.js'
import { PANE, paneIsUp, paneUp } from './app/panes.js'
import { paint } from './app/flights.js'
import { applyColours, applyMode, backFromLegend, choose, chooseBlink, chooseRefresh, chooseSpeed, chooseStyle, openLegend, openSettings, restartSample } from './app/settings.js'
import { findHome, playDemo, startPolling, stopPolling } from './app/poll.js'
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
    session.colours = presetName(await $.store.get('colours')) ?? DEFAULT_PRESET
    sample.stop()
    session.theme = themeOf(session.colours)
    session.blink = blinkName(await $.store.get('blink')) ?? DEFAULT_BLINK
    session.speed = speedName(await $.store.get('blinkSpeed')) ?? DEFAULT_SPEED // a store of an older round has neither key
    session.style = styleName(await $.store.get('blinkStyle')) ?? DEFAULT_STYLE
    live.setMs(blinkMs(session.blink), speedMs(session.speed))
    // One warning per session when the on switch is set in a directory that is no firstmate home (not on stdout: it would
    // break the screen). The live pane then shows the same text as its one line.
    session.root = await findHome($)
    if (!session.root) $.ui.toast(noHome(session.dir))
    session.refresh = refreshName(await $.store.get('refresh')) ?? DEFAULT_REFRESH
    await $.command.register({ name: 'quarterdeck', description: 'Open or close the quarterdeck', immediate: true })
    await $.command.register({ name: 'quarterdeck-demo', description: 'Open or close the quarterdeck demo (invented crew)', immediate: true })
    await $.command.register({ name: 'quarterdeck-settings', description: 'Open the quarterdeck settings: /quarterdeck-settings [preset]', immediate: true })
    return next(e)
  })

  on('command.run', { command: 'quarterdeck' }, async ($, e, next) => {
    if (!active) return next(e)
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
  })

  on('command.run', { command: 'quarterdeck-demo' }, async ($, e, next) => {
    if (!active) return next(e)
    if (await paneIsUp($)) {
      const wasDemo = session.demo
      await $.ui.close({ id: PANE }) // the ui.close hook stops the demo or the live poll
      if (wasDemo) return {}
    }
    stopPolling()
    await $.ui.open({ id: PANE, title: 'Quarterdeck demo', closeOnEscape: true, columns: COLUMNS })
    await playDemo($)
    return {}
  })

  on('command.run', { command: 'quarterdeck-settings' }, async ($, e, next) => {
    if (!active) return next(e)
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
    session.picked = session.colours
    session.pickedBlink = session.blink
    session.pickedSpeed = session.speed
    session.pickedStyle = session.style
    session.focused = PRESET_KEY + session.colours // the saved preset holds the ring at the opening
    await openSettings($)
    await restartSample($)
    return {}
  })

  // The ring moves onto a choice: the sample follows it. A row the ring leaves without Enter goes back to its saved value
  // (and the sample with it). The ring walks every choice of every row with the arrows and Tab alike.
  on('ui.focus', { requestId: SETTINGS_PANE }, async ($, e, next) => {
    // `element` is the key of the element taking the ring; the test harness hands a `$.ui.focus` call over as `key`.
    const el = e.element ?? (e as { key?: string }).key ?? ''
    if (active) {
      const is = (prefix: string) => el.startsWith(prefix)
      if (!is(PRESET_KEY)) session.picked = session.colours
      if (!is(BLINK_KEY)) session.pickedBlink = session.blink
      if (!is(SPEED_KEY)) session.pickedSpeed = session.speed
      if (!is(STYLE_KEY)) session.pickedStyle = session.style
      if (is(PRESET_KEY)) session.picked = presetName(el.slice(PRESET_KEY.length)) ?? session.picked
      if (is(BLINK_KEY)) session.pickedBlink = blinkName(el.slice(BLINK_KEY.length)) ?? session.pickedBlink
      if (is(SPEED_KEY)) session.pickedSpeed = speedName(el.slice(SPEED_KEY.length)) ?? session.pickedSpeed
      if (is(STYLE_KEY)) session.pickedStyle = styleName(el.slice(STYLE_KEY.length)) ?? session.pickedStyle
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
      return settingsPane($.ui.resolve(e) as unknown as SettingsUi, { saved: session.colours, picked: session.picked, blink: session.blink, pickedBlink: session.pickedBlink, speed: session.speed, pickedSpeed: session.pickedSpeed, style: session.style, pickedStyle: session.pickedStyle, refresh: session.refresh, reversed: (id) => sample.look(id, session.pickedStyle, themeOf(session.picked)), focused: session.focused, cols, bodyRows: e.props?.scroll?.bodyRows, press: (name) => void choose($, name), pressLegend: () => void openLegend($), pressBlink: (name) => void chooseBlink($, name), pressSpeed: (name) => void chooseSpeed($, name), pressStyle: (name) => void chooseStyle($, name), pressRefresh: (name) => void chooseRefresh($, name) }) as RenderElement
    }
    if (active && e.requestId === LEGEND_PANE) return legendPane($.ui.resolve(e) as unknown as SettingsUi, { theme: themeOf(session.colours), cols: bodyCols(e), pressBack: () => void backFromLegend($, $.ui.close({ id: LEGEND_PANE })) }) as RenderElement
    if (!active || e.requestId !== PANE) return next(e)
    const ui = $.ui.resolve(e) as unknown as SettingsUi
    const line = (text: string, dim?: boolean) => ui.Text({ wrap: 'truncate-end', dimColor: dim, children: [text] }) as RenderElement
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
    return quarterdeck(ui, { ...session.shown, paint, cols, theme: session.theme, reversed: (id) => live.look(id, session.style, session.theme) }) as RenderElement
  })
}
