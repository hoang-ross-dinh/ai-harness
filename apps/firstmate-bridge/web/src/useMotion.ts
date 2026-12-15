// The React side of the motion: one Animator for the page and one blink timer that runs only while a blink is left.
import { useEffect, useReducer, useState, useSyncExternalStore } from 'react'
import type { Crew } from '../../server/crew/types'
import type { Settings } from '../../server/settings/choices'
import { Animator, BLINK_TICK_MS, rowIds } from './motion'

export const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
type Match = (q: string) => Pick<MediaQueryList, 'matches' | 'addEventListener' | 'removeEventListener'>

// The store of the preference, over a `matchMedia` that a test can replace.
export function reducedMotionStore(matchMedia: Match | undefined) {
  const q = () => matchMedia?.(REDUCED_QUERY)
  return {
    subscribe: (cb: () => void) => {
      const m = q()
      m?.addEventListener('change', cb)
      return () => m?.removeEventListener('change', cb)
    },
    get: () => q()?.matches ?? false,
  }
}
const store = reducedMotionStore(typeof window !== 'undefined' ? window.matchMedia?.bind(window) : undefined)

// The reduced-motion preference of the person. It follows a change while the page is open.
export const useReducedMotion = (): boolean => useSyncExternalStore(store.subscribe, store.get, () => false)

export function useMotion(crew: Crew | undefined, collapse: boolean, { blink, speed }: Pick<Settings, 'blink' | 'speed'>, closed?: ReadonlySet<string>): Animator {
  const reduced = useReducedMotion()
  const [animator] = useState(() => new Animator({ blink, speed, reduced }))
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    animator.configure({ blink, speed, reduced })
    redraw()
  }, [animator, blink, speed, reduced])

  useEffect(() => {
    if (!crew) return
    animator.ingest(crew, rowIds(crew, collapse, closed), Date.now())
    redraw()
  }, [animator, crew, collapse, closed])

  // A flight lands, or the layer ends the flights: the schedule changed outside of a crew update.
  useEffect(() => animator.subscribe(redraw), [animator])

  // The timer exists while a blink is left, because a blink follows the clock. A flight needs none, the browser moves it. The last tick
  // clears the blinks, the redraw sees `blinking` is false and ends the timer.
  const blinking = animator.blinking
  useEffect(() => {
    if (!blinking) return
    const t = setInterval(() => {
      animator.frame(Date.now())
      redraw()
    }, BLINK_TICK_MS)
    return () => clearInterval(t)
  }, [animator, blinking])

  return animator
}
