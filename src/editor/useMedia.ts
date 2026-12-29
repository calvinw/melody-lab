import { useSyncExternalStore } from 'react'

export const useMedia = (query: string) => {
  return useSyncExternalStore((l) => {
    const m = window.matchMedia(query)
    m.addEventListener('change', l)
    return () => m.removeEventListener('change', l)
  }, () => window.matchMedia(query).matches)
}
/** Screens without room for the sidebar: phones either way up, and tablets held upright. */
export const SMALL = '(max-width: 1023px), (max-height: 499px)'
export const useSmall = () => useMedia(SMALL)
