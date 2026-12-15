import { useEffect, useRef, useState } from 'react'
import type { Crew } from '../../server/crew/types'
import { flipFold, foldOf, openForMessages, type Fold } from './view'

// The fold of the second mates of one tab. `seed` says which mates start folded, and it is asked once, when the first crew arrives.
// A message into a folded mate opens it, unless the person folded it by hand.
export function useFold(crew: Crew | undefined, seed: (crew: Crew) => Iterable<string>): { closed: ReadonlySet<string>; flip: (id: string) => void } {
  const [fold, setFold] = useState<Fold>(() => foldOf())
  const seen = useRef<ReadonlySet<string> | undefined>(undefined)
  const seeded = useRef(false)
  useEffect(() => {
    if (!crew) return
    if (!seeded.current) {
      seeded.current = true
      setFold(foldOf(seed(crew)))
      seen.current = openForMessages(foldOf(), crew, undefined).seen
      return
    }
    const next = openForMessages(fold, crew, seen.current)
    seen.current = next.seen
    if (next.fold !== fold) setFold(next.fold)
    // `fold` is read here but must not re-run the effect: only a new crew carries new messages.
  }, [crew])
  return { closed: fold.closed, flip: (id) => setFold((f) => flipFold(f, id)) }
}
