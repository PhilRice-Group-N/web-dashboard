import { useCallback, useEffect, useRef, useState } from 'react'

/** A heading counts as current once its top passes this far below the viewport top (header + phone contents bar). */
const OFFSET = 140

/**
 * The heading being read, for the "On this page" list.
 * The last heading whose top has passed the offset is current; at the very bottom of the page the last heading is.
 * `jumpTo` pins a heading the visitor clicked, even when it is too close to the end to reach the top,
 * until they scroll by themselves again.
 */
export function useActiveHeading(ids: string[]) {
  const [active, setActive] = useState<string | undefined>(ids[0])
  const pinned = useRef<string | null>(null)
  const key = ids.join('|')

  useEffect(() => {
    pinned.current = null
    const compute = () => {
      if (pinned.current) return
      let current = ids[0]
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= OFFSET) current = id
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      if (atBottom && window.scrollY > 0) current = ids[ids.length - 1]
      setActive(current)
    }
    const unpin = () => {
      pinned.current = null
    }
    compute()
    window.addEventListener('scroll', compute, { passive: true })
    window.addEventListener('resize', compute)
    window.addEventListener('wheel', unpin, { passive: true })
    window.addEventListener('touchstart', unpin, { passive: true })
    window.addEventListener('keydown', unpin)
    return () => {
      window.removeEventListener('scroll', compute)
      window.removeEventListener('resize', compute)
      window.removeEventListener('wheel', unpin)
      window.removeEventListener('touchstart', unpin)
      window.removeEventListener('keydown', unpin)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const jumpTo = useCallback((id: string) => {
    pinned.current = id
    setActive(id)
  }, [])

  return { active, jumpTo }
}
