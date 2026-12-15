// The demo crew as a React value. It is the only thing the demo page reads: no query, no stream, no record.
import { useEffect, useState } from 'react'
import type { Crew } from '../../server/crew/types'
import { demoCrew } from './demo'

export const DEMO_TICK_MS = 100

export function useDemoCrew(): Crew {
  const [base] = useState(Date.now)
  const [crew, setCrew] = useState(() => demoCrew(base, base))
  useEffect(() => {
    const t = setInterval(() => {
      const next = demoCrew(base, Date.now())
      // The same records give the same crew, so an unchanged crew keeps its identity and makes no flight and no redraw.
      setCrew((prev) => (JSON.stringify(next) === JSON.stringify(prev) ? prev : next))
    }, DEMO_TICK_MS)
    return () => clearInterval(t)
  }, [base])
  return crew
}
