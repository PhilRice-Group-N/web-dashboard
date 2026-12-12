import { useEffect, useRef, type ReactNode } from 'react'
import { useReducedMotion } from '../hooks'

/**
 * One black backdrop for the wrapped sections, with a scoop pouring rice down the left side into a pile resting on the footer's top edge.
 * The rice sits behind the content and pours further as you scroll. Wide screens only; the sections leave a gutter
 * for it (`.rice-page` in styles.css). Smaller screens just get the pile.
 */
export function RiceFall({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    // `--fall` is how far down the stream has got; without it (reduced motion) the whole stream shows.
    const onScroll = () => el.style.setProperty('--fall', `${window.innerHeight * 0.92 - el.getBoundingClientRect().top}px`)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      el.style.removeProperty('--fall')
    }
  }, [reduce])

  return (
    <div ref={ref} className="rice-page relative overflow-x-clip bg-black">
      {/* Room for the scoop (its wood ends about 280px down), so "How it works" starts 40px below it. */}
      <div className="hidden h-[256px] xl:block" aria-hidden />
      {children}
      <img src="/landing/rice-spoon.webp" alt="" width={293} height={476} className="pointer-events-none absolute top-0 left-[-12px] hidden -scale-x-100 xl:block" />
      {/* The pour starts where the scoop photo fades out; full strength through "How it works", fainter below. */}
      <div
        className="pointer-events-none absolute top-[452px] left-[156px] bottom-[190px] hidden w-[109px] mix-blend-screen [mask-image:linear-gradient(to_bottom,transparent,#000_24px,#000_180vh,rgb(0_0_0/0.35)_260vh)] xl:block"
        aria-hidden
      >
        <div className="size-full bg-[url(/landing/rice-stream.webp)] bg-[length:109px_1346px] bg-repeat-y [mask-image:linear-gradient(to_bottom,#000_calc(var(--fall,100000px)_-_632px),transparent_calc(var(--fall,100000px)_-_452px))]" />
      </div>
      {/* The pile, as dim as the stream above it: under the last section on phones, at the foot of the stream from xl. */}
      <div className="pointer-events-none flex justify-center xl:absolute xl:bottom-0 xl:left-[-13px] xl:block xl:w-[446px]">
        <img src="/landing/rice-pile.webp" alt="" width={446} height={248} loading="lazy" className="h-auto w-full max-w-[446px] -scale-x-100 opacity-35" />
      </div>
    </div>
  )
}
