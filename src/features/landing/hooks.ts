import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { scans } from '@/mocks/seed'

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)')

/** Smooth-scroll to an element id, offset by the sticky header (scroll-margin in styles.css). */
export function smoothScrollTo(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

/** Anchor click handler: `<a href="#how" onClick={onAnchor}>`. */
export function onAnchor(e: React.MouseEvent<HTMLAnchorElement>) {
  const id = e.currentTarget.hash.slice(1)
  if (!id) return
  e.preventDefault()
  smoothScrollTo(id)
  history.replaceState(null, '', `#${id}`)
}

/** True once the element has scrolled into view (stays true). */
export function useInView<T extends Element>(threshold = 0.25) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || inView) return
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setInView(true), { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [inView, threshold])
  return [ref, inView] as const
}

/** Animates 0 → target once `start` is true (ease-out). */
export function useCountUp(target: number, start: boolean, duration = 1200) {
  const reduce = useReducedMotion()
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!start) return
    if (reduce) return setValue(target)
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration)
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, start, duration, reduce])
  return value
}

/**
 * Sample scan used by the landing-page demos (hero animation, before/after, pipeline).
 * Comes from the mock seed today; when the backend exists, replace with a bundled static sample
 * so the public page never depends on live customer data.
 */
export const DEMO_SAMPLE = (() => {
  const graded = scans.filter((s) => s.factors && s.detections.length >= 14 && s.detections.length <= 26)
  return graded.find((s) => s.grade === 'g2' && s.detections.some((d) => d.label !== 'clear')) ?? graded[0] ?? scans.find((s) => s.factors)!
})()
