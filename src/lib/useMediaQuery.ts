import { useSyncExternalStore } from 'react'

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => matchMedia(query).matches,
    () => false,
  )
}

/** < 640px (Tailwind `sm`) */
export const useIsMobile = () => useMediaQuery('(max-width: 639px)')
/** < 1024px (Tailwind `lg`) — sidebar becomes a drawer */
export const useIsCompact = () => useMediaQuery('(max-width: 1023px)')
