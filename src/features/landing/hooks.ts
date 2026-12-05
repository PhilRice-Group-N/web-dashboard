import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { scans } from '@/mocks/seed'
import { wholeKernelLength } from '@/lib/chalkiness'

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)')

const HEADER_PX = 56 // sticky header height (h-14)
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * Animated scroll to an element id, offset by the sticky header. Uses its own rAF animation instead of
 * native smooth scrolling, so the glide looks the same in every browser (duration scales with distance).
 * Any wheel/touch/key input cancels it so the user is never fighting the page.
 */
export function smoothScrollTo(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const start = window.scrollY
  const target = Math.max(0, Math.min(el.getBoundingClientRect().top + start - HEADER_PX, document.documentElement.scrollHeight - window.innerHeight))
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return window.scrollTo(0, target)

  const distance = target - start
  const duration = Math.min(1400, 450 + Math.abs(distance) * 0.35)
  const t0 = performance.now()
  let raf = 0
  const cancel = () => {
    cancelAnimationFrame(raf)
    for (const ev of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(ev, cancel)
  }
  for (const ev of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(ev, cancel, { passive: true })
  const step = (now: number) => {
    const p = Math.min(1, (now - t0) / duration)
    window.scrollTo(0, start + distance * easeInOutCubic(p))
    if (p < 1) raf = requestAnimationFrame(step)
    else cancel()
  }
  raf = requestAnimationFrame(step)
}

/**
 * Anchor click handler: `<a href="#how" onClick={onAnchor}>`. Deliberately does not change the URL hash —
 * the router reacts to hash changes by jumping to the element instantly, which would cut the animation.
 */
export function onAnchor(e: React.MouseEvent<HTMLAnchorElement>) {
  const id = e.currentTarget.hash.slice(1)
  if (!id) return
  e.preventDefault()
  smoothScrollTo(id)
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
  const firstPair = (s: (typeof scans)[number]) => s.kernels.filter((k) => k.pair === 0)
  const graded = scans.filter((s) => s.chalk && firstPair(s).length >= 22 && firstPair(s).length <= 30)
  const chalkyPair = (s: (typeof scans)[number]) => firstPair(s).filter((k) => (k.r_chalk ?? 0) >= 0.5).length >= 2
  return graded.find((s) => s.chalk!.count_chalky_pct >= 5 && s.chalk!.count_chalky_pct < 12 && chalkyPair(s)) ?? graded[0] ?? scans.find((s) => s.chalk)!
})()

/** Kernels of the demo sample's first image pair (what the demos draw) and its whole-kernel reference length. */
export const DEMO_KERNELS = DEMO_SAMPLE.kernels.filter((k) => k.pair === 0)
export const DEMO_WHOLE = wholeKernelLength(DEMO_SAMPLE.kernels)
