import { useState } from 'react'
import type { Mode } from './theme'

export const MODE_KEY = 'bridge-theme'

// The theme is a choice of this browser, not a shared setting: the stored value wins, then the system preference.
export function initialMode(stored: string | null | undefined, prefersDark: boolean): Mode {
  return stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light'
}

export function useMode(): [Mode, (mode: Mode) => void] {
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window === 'undefined') return 'light'
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(MODE_KEY)
    } catch {
      // A browser that blocks storage keeps the system preference.
    }
    return initialMode(stored, window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  })
  const choose = (next: Mode) => {
    setMode(next)
    try {
      window.localStorage.setItem(MODE_KEY, next)
    } catch {
      // The choice then lasts until the tab closes.
    }
  }
  return [mode, choose]
}
