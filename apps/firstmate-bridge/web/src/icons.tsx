// The few icons of the app, as inline SVG. A package for six paths would add a dependency, and the page loads nothing from another host.
import type { ReactNode } from 'react'

const Svg = ({ children, size = 16 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
    {children}
  </svg>
)

export const LogoIcon = () => (
  <Svg size={24}>
    <path d="M12 3v3M8 6h8M6 21l3-15M18 21l-3-15M5 21h14M8 14h8" />
  </Svg>
)
export const PauseIcon = () => (
  <Svg>
    <path d="M9 5v14M15 5v14" />
  </Svg>
)
export const PlayIcon = () => (
  <Svg>
    <path d="M7 4l13 8-13 8z" />
  </Svg>
)
export const MoonIcon = () => (
  <Svg>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Svg>
)
export const SunIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
)
export const SlidersIcon = () => (
  <Svg>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" />
  </Svg>
)
export const ChevronIcon = ({ open }: { open: boolean }) => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" style={{ transform: open ? undefined : 'rotate(-90deg)' }}>
    <path d="M6 9l6 6 6-6" />
  </svg>
)
export const HelpIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
  </Svg>
)
export const CloseIcon = () => (
  <Svg>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
)
export const TasksIcon = () => (
  <Svg size={18}>
    <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
  </Svg>
)
export const CrewIcon = () => (
  <Svg size={18}>
    <circle cx="12" cy="5" r="2.5" />
    <circle cx="5" cy="19" r="2.5" />
    <circle cx="19" cy="19" r="2.5" />
    <path d="M12 7.5v4M12 11.5H5v5M12 11.5h7v5" />
  </Svg>
)
export const DiskIcon = () => (
  <Svg size={14}>
    <path d="M5 3h11l3 3v15H5zM8 3v6h7V3M8 21v-7h8v7" />
  </Svg>
)
export const PlaneIcon = () => (
  <Svg size={14}>
    <path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />
  </Svg>
)
export const CommentIcon = () => (
  <Svg size={14}>
    <path d="M4 5h16v11H9l-5 4z" />
  </Svg>
)
