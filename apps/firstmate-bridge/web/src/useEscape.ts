import { useEffect } from 'react'

// Runs `onEscape` on Esc while `active`. `capture` puts the listener on the window before the page's own, so a popover inside a panel
// can take the key and stop it: the first Esc closes the popover, the next one closes the panel.
export function useEscape(active: boolean, onEscape: () => void, capture = false) {
  useEffect(() => {
    if (!active) return
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (capture) e.stopPropagation()
      onEscape()
    }
    const target: Window | Document = capture ? window : document
    target.addEventListener('keydown', on as EventListener, capture)
    return () => target.removeEventListener('keydown', on as EventListener, capture)
  }, [active, onEscape, capture])
}
