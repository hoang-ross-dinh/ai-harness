// quarterdeck blinkers: the timers behind the blinking names of the live pane and of the settings sample.
import type { EngineInterface as Host } from 'claude-code'
import type { BlinkStyle, Dir, Theme, Timer } from '../types.js'
import { SETTINGS_PANE } from '../view/settings-pane.js'
import { Blinks, DEFAULT_BLINK, DEFAULT_SPEED, blinkLook, blinkMs, speedMs } from '../view/blink.js'
import { paneUp } from './panes.js'

// The blinking names of one drawing. One timer serves every blinking receiver: it wakes at the next change of any of them,
// so each step falls 250 ms after its own arrival. `now` is the time of the last arrival or wake, and the drawing reads
// the phase at that time. The live pane and the sample of the settings pane each have one.
export class Blinker {
  pane?: string
  now: number
  blinks!: Blinks
  timer?: Timer

  constructor(ms: number, step: number, pane?: string) {
    this.pane = pane // the pane that shows this blink, when it has its own: its timer ends with the pane
    this.now = 0
    this.setMs(ms, step)
  }

  setMs(ms: number, step: number) {
    this.stop()
    this.blinks = new Blinks(ms, step)
  }

  // false while the name is normal, else { style, dir } for the drawing
  look(id: string, style: BlinkStyle, theme: Theme) {
    return blinkLook(this.blinks, id, this.now, style, theme)
  }

  stop() {
    this.timer?.cancel()
    this.timer = undefined
    this.blinks?.clear()
  }
}

// A message arrived at `id`: its name starts to blink, or starts again. (`$` is never passed to a method, so these are
// functions of the mod, not methods of Blinker.)
export async function arrive($: Host, b: Blinker, id: string, dir: Dir) {
  b.now = await $.clock.now()
  b.blinks.start(id, b.now, dir)
  $.ui.invalidate('ui.render') // also with blink off: the settings pane names the highlighted time in its sample line
  schedule($, b) // sets no timer when no name blinks (blink off)
}

function schedule($: Host, b: Blinker) {
  b.timer?.cancel()
  b.timer = undefined
  const wait = b.blinks.untilNext(b.now)
  if (wait === null) return
  b.timer = $.clock.after(wait, async () => {
    b.timer = undefined
    if (b.pane && !(await paneUp($, b.pane))) return b.stop() // a pane closed with Escape skips the ui.close hook
    b.now = await $.clock.now()
    b.blinks.prune(b.now)
    $.ui.invalidate('ui.render')
    schedule($, b)
  })
}

export const live = new Blinker(blinkMs(DEFAULT_BLINK), speedMs(DEFAULT_SPEED)) // the names that blink in the pane
export const sample = new Blinker(blinkMs(DEFAULT_BLINK), speedMs(DEFAULT_SPEED), SETTINGS_PANE) // the name that blinks in the sample of the settings pane
