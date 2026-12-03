import { useEffect, useRef, type ReactNode } from 'react'
import { GrainImage } from '@/components/GrainImage'
import { RiceMacro, RiceTerraces } from '@/components/illustrations'
import { DEMO_SAMPLE, useReducedMotion } from '../hooks'
import { PrototypeBlueprint } from './Prototype'

interface Shot {
  caption: string
  /** Real photo in /public (e.g. '/about/bts/rig-build.jpg'). */
  src?: string
  /** Illustrated placeholder until a photo exists. */
  art?: ReactNode
}

const s = DEMO_SAMPLE

/**
 * Behind-the-scenes strip. Replace each `art` placeholder with a real `src` photo
 * (landscape ~1200x900 JPG works best), or add new entries.
 */
const SHOTS: Shot[] = [
  { caption: 'Building the capture rig', art: <PrototypeBlueprint compact /> },
  { caption: 'Grains on black felt, white-LED', art: <GrainImage detections={s.detections} seed={s.seed} mode="raw" preserveAspectRatio="xMidYMid slice" /> },
  { caption: 'The same tray under infrared', art: <GrainImage detections={s.detections} seed={s.seed} mode="ir" preserveAspectRatio="xMidYMid slice" /> },
  { caption: 'Labelling grains for training', art: <GrainImage detections={s.detections} seed={s.seed} mode="annotated" preserveAspectRatio="xMidYMid slice" /> },
  { caption: 'Collecting rice samples', art: <RiceMacro className="h-full w-full" /> },
  { caption: 'Where the rice comes from', art: <RiceTerraces className="h-full w-full" /> },
]

const SPEED = 0.35 // px per frame

/** Slowly auto-scrolling, draggable photo strip. Pauses on hover, drag or touch; static with reduced motion. */
export function BehindTheScenes() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const paused = useRef(false)
  const drag = useRef<{ x: number; left: number } | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    let raf = 0
    let acc = 0
    const tick = () => {
      if (!paused.current && !drag.current) {
        acc += SPEED
        const step = Math.floor(acc)
        acc -= step
        el.scrollLeft += step
        // Items are rendered twice; jump back by one copy for a seamless loop.
        const half = el.scrollWidth / 2
        if (el.scrollLeft >= half) el.scrollLeft -= half
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduce])

  const items = reduce ? SHOTS : [...SHOTS, ...SHOTS]

  return (
    <div
      ref={ref}
      className="scrollbar-none -mx-4 flex cursor-grab gap-4 overflow-x-auto px-4 select-none active:cursor-grabbing sm:-mx-6 sm:px-6"
      onPointerEnter={(e) => e.pointerType === 'mouse' && (paused.current = true)}
      onPointerLeave={() => {
        paused.current = false
        drag.current = null
      }}
      onTouchStart={() => (paused.current = true)}
      onTouchEnd={() => setTimeout(() => (paused.current = false), 2500)}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse') return
        drag.current = { x: e.clientX, left: ref.current!.scrollLeft }
      }}
      onPointerMove={(e) => {
        if (!drag.current || !ref.current) return
        ref.current.scrollLeft = drag.current.left - (e.clientX - drag.current.x)
      }}
      onPointerUp={() => (drag.current = null)}
      aria-label="Behind the scenes photos"
      role="region"
    >
      {items.map((shot, i) => (
        <figure key={i} className="w-[260px] shrink-0 sm:w-[340px]" aria-hidden={i >= SHOTS.length}>
          <div className="aspect-[4/3] overflow-hidden rounded-xl bg-surface-2 shadow-sm">
            {shot.src ? <img src={shot.src} alt={shot.caption} loading="lazy" draggable={false} className="h-full w-full object-cover" /> : shot.art}
          </div>
          <figcaption className="mt-2 text-xs text-fg-muted">{shot.caption}</figcaption>
        </figure>
      ))}
    </div>
  )
}
