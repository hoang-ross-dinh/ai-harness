// The React side of the motion: one Animator for the page and one frame timer that runs only while something moves.
import { useEffect, useReducer, useState, useSyncExternalStore } from 'react'
import type { Crew } from '../../server/crew/types'
import type { Settings } from '../../server/settings/choices'
import { Animator, FRAME_MS, rowIds } from './motion'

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

  // The timer exists while a flight or a blink is left. The last frame clears them, the redraw sees `active` is false and ends the timer.
  const active = animator.active
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => {
      animator.frame(Date.now())
      redraw()
    }, FRAME_MS)
    return () => clearInterval(t)
  }, [animator, active])

  return animator
}
