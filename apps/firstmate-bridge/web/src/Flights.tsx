// The box that holds the crew map and the layer of its flights. The layer lies over the map, is hidden from the screen reader and takes
// no pointer event, so a flight never gets in the way of a click or a tooltip on the rows under it.
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { FlightLayer } from './flightplay'
import type { Animator } from './motion'
import type { Preset } from './theme'

export function Flights({ animator, preset, children }: { animator: Animator; preset: Preset; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const ctl = useRef<FlightLayer | null>(null)

  useLayoutEffect(() => {
    const [h, l] = [host.current!, layer.current!]
    const c = (ctl.current = new FlightLayer(h, l, animator))
    // A resize moves the marks, so the flights that run end. The first report only tells the size that the box has already.
    let size = ''
    const watch =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(([e]) => {
            const now = `${e!.contentRect.width}x${e!.contentRect.height}`
            if (size && size !== now) animator.relayout()
            size = now
          })
    watch?.observe(h)
    return () => {
      watch?.disconnect()
      c.dispose()
      ctl.current = null
    }
  }, [animator])

  // After every draw, so a flight that became ready (a new message, a relay) starts at once.
  useLayoutEffect(() => ctl.current?.sync(preset))

  return (
    <div ref={host} style={{ position: 'relative' }}>
      {children}
      <div ref={layer} data-flights aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} />
    </div>
  )
}
