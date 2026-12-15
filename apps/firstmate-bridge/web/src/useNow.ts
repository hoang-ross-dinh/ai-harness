import { useEffect, useState } from 'react'

// The age text advances on this tick, like the Quarterdeck pane does at each refresh.
const TICK_MS = 2000
export const useNow = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(t)
  }, [])
  return now
}
