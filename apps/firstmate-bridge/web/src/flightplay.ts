// The drawing of the flights. The schedule (which flight, in which order, when it may start) is the pure `Animator` of motion.ts.
// This file measures the map and plays each ready flight with the Web Animations API on a layer above the map, so the browser moves
// the dot in pixels and a hop is one smooth move, not a jump from text row to text row.
import { DOT, TRAIL_OPACITY, TRAIL_STAGGER_MS, flightDuration, flightPath, pathLength, pathOffsets, type Animator, type Box, type Flight, type Pt } from './motion'
import { MONO, type Preset } from './theme'

export interface Plan {
  points: Pt[]
  offsets: number[]
  duration: number
}

// The path of one flight from the boxes of the host, the two marks and the lane.
export function planFlight(host: Box, from: Box, to: Box, lane: Box): Plan {
  const points = flightPath(host, from, to, lane)
  return { points, offsets: pathOffsets(points), duration: flightDuration(pathLength(points)) }
}

interface Playing {
  flight: Flight
  el: HTMLElement
  anim: Animation
}

// The lane of a hop is the line of the list that the child hangs on: the trunk under the firstmate for a second mate, and the branch of
// its second mate for a worker. An instruction goes down to the child and a report comes up from it.
const parentOf = (f: Flight) => (f.dir === 'down' ? f.msg.from : f.msg.to)

export class FlightLayer {
  private playing = new Set<Playing>()
  private epoch: number

  constructor(
    private host: HTMLElement,
    private layer: HTMLElement,
    private animator: Animator,
  ) {
    this.epoch = animator.epoch
  }

  // Called after every draw of the page: ends what the layout has made wrong, then starts the flights that may start.
  sync(preset: Preset) {
    if (this.epoch !== this.animator.epoch) {
      this.epoch = this.animator.epoch
      this.clear(() => true)
    }
    // A flight that left the schedule while it flew (a burst pushed it out) is cut at once. A landed one keeps its trail until it ends.
    this.clear((p) => p.flight.status === 'flying' && !this.animator.flights.includes(p.flight))
    for (const f of this.animator.ready()) this.start(f, preset)
  }

  dispose() {
    this.clear(() => true)
  }

  private clear(which: (p: Playing) => boolean) {
    for (const p of this.playing)
      if (which(p)) {
        p.anim.cancel()
        p.el.remove()
        this.playing.delete(p)
      }
  }

  private find(attr: 'mark' | 'trunk' | 'branch', id?: string): HTMLElement | undefined {
    const all = Array.from(this.host.querySelectorAll<HTMLElement>(`[data-${attr}]`))
    return all.find((e) => id === undefined || e.dataset[attr] === id)
  }

  private measure(f: Flight): Plan | null {
    const parent = parentOf(f)
    const [a, b] = [this.find('mark', f.msg.from), this.find('mark', f.msg.to)]
    const lane = parent === 'firstmate' ? this.find('trunk') : this.find('branch', parent)
    if (!a || !b || !lane) return null
    return planFlight(this.host.getBoundingClientRect(), a.getBoundingClientRect(), b.getBoundingClientRect(), lane.getBoundingClientRect())
  }

  private start(f: Flight, preset: Preset) {
    const plan = this.measure(f)
    // A hop that cannot be measured (its row is not on the page) or a browser without the API draws no flight, and the receiver blinks.
    if (!plan || typeof this.layer.animate !== 'function') return this.animator.land(f, Date.now())
    this.animator.launch(f)
    const frames = plan.points.map((p, i) => ({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`, offset: plan.offsets[i]! }))
    DOT.forEach((glyph, k) => {
      const el = this.layer.ownerDocument.createElement('span')
      el.textContent = glyph
      Object.assign(el.style, { position: 'absolute', left: '0', top: '0', fontFamily: MONO, fontSize: '14px', lineHeight: '1', willChange: 'transform', color: preset.hues[f.dir], opacity: String(TRAIL_OPACITY[k]) })
      this.layer.appendChild(el)
      // `fill: both` holds the glyph on the sender mark for its stagger, so the four start as one dot and then stretch into a trail.
      const anim = el.animate(frames, { duration: plan.duration, delay: k * TRAIL_STAGGER_MS, easing: 'ease-in-out', fill: 'both' })
      const p: Playing = { flight: f, el, anim }
      this.playing.add(p)
      anim.onfinish = () => {
        el.remove()
        this.playing.delete(p)
        // The head arrives first, and its arrival is the arrival of the flight: it starts the blink and the relay behind it.
        if (k === 0) this.animator.land(f, Date.now())
      }
    })
  }
}
