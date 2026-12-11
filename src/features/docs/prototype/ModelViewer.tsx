import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PrototypeScene } from './scene'

type Toggle = { id: string; label: string; initial: boolean; apply: (s: PrototypeScene, on: boolean) => void }

/** The toolbar from the team's model viewer, in the same order. */
const TOGGLES: Toggle[] = [
  { id: 'cover', label: 'Cover', initial: true, apply: (s, on) => s.setVisible('cover', on) },
  { id: 'pi', label: 'Raspberry Pi 5', initial: true, apply: (s, on) => s.setVisible('pi', on) },
  { id: 'screen', label: 'Screen', initial: true, apply: (s, on) => s.setVisible('screen', on) },
  { id: 'explode', label: 'Explode', initial: false, apply: (s, on) => s.setExploded(on) },
  { id: 'wire', label: 'Wireframe', initial: false, apply: (s, on) => s.setWireframe(on) },
  { id: 'rotate', label: 'Auto-rotate', initial: false, apply: (s, on) => s.setAutoRotate(on) },
]

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

const BTN =
  'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors motion-reduce:transition-none border-forest-fg/25 text-forest-fg/85 hover:border-forest-fg/50 hover:text-forest-fg'

/** Interactive 3D model of the capture rig: drag to rotate, zoom, and take it apart. */
export function ModelViewer({ caption = 'The team’s 3D model of the prototype, drawn to its dimensions in millimetres.' }: { caption?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<PrototypeScene | null>(null)
  const [state, setState] = useState<Record<string, boolean>>(() => Object.fromEntries(TOGGLES.map((t) => [t.id, t.initial])))
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [wheel, setWheel] = useState(false)

  useEffect(() => {
    let disposed = false
    let io: IntersectionObserver | undefined
    import('./scene')
      .then(({ createPrototypeScene }) => {
        if (disposed || !canvas.current) return
        const s = createPrototypeScene(canvas.current, {
          background: css('--forest') || '#1e3326',
          grid: [css('--primary') || '#4a6b4f', css('--forest-2') || '#253d2d'],
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        })
        sceneRef.current = s
        io = new IntersectionObserver(([e]) => s.setActive(!!e?.isIntersecting))
        io.observe(canvas.current)
        setStatus('ready')
      })
      .catch(() => !disposed && setStatus('failed'))
    return () => {
      disposed = true
      io?.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

  // Scrolling the page over the model should scroll the page. Wheel zoom turns on after a click inside, and off when the pointer leaves.
  useEffect(() => sceneRef.current?.setWheelZoom(wheel), [wheel, status])

  const toggle = (t: Toggle) => {
    const on = !state[t.id]
    setState((s) => ({ ...s, [t.id]: on }))
    if (sceneRef.current) t.apply(sceneRef.current, on)
  }

  return (
    <figure className="max-w-3xl">
      <div className="overflow-hidden rounded-2xl bg-forest text-forest-fg" onPointerLeave={() => setWheel(false)}>
        <div className="relative aspect-[4/3] sm:aspect-[16/10]">
          <canvas
            ref={canvas}
            className={cn('block size-full touch-none', status === 'ready' ? 'cursor-grab active:cursor-grabbing' : 'invisible')}
            aria-label="Interactive 3D model of the GrainVision prototype. Drag to rotate."
            onPointerDown={() => setWheel(true)}
          />
          {status !== 'ready' && (
            <img src="/about/prototype.webp" alt="Render of the GrainVision prototype" className="absolute inset-0 size-full object-cover" width={992} height={706} />
          )}
          {status === 'ready' && (
            <p className="pointer-events-none absolute top-3 left-4 text-sm text-forest-fg/70">
              {wheel ? 'Scroll or pinch to zoom' : 'Drag to rotate. Click the model to zoom with scroll.'}
            </p>
          )}
          {status === 'failed' && <p className="absolute inset-x-4 bottom-3 text-sm text-forest-fg">The 3D model could not load in this browser, so here is a render instead.</p>}
        </div>

        {status === 'ready' && (
          <div className="flex flex-wrap gap-2 border-t border-white/10 p-3 sm:p-4" role="toolbar" aria-label="Model controls">
            {TOGGLES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={state[t.id]}
                onClick={() => toggle(t)}
                className={cn(BTN, state[t.id] && 'border-gold bg-gold/10 text-gold hover:border-gold hover:text-gold')}
              >
                {t.label}
              </button>
            ))}
            <span className="ml-auto flex gap-2">
              <button type="button" className={cn(BTN, 'px-2.5')} onClick={() => sceneRef.current?.zoom(0.8)} aria-label="Zoom in">
                <Plus className="size-4" aria-hidden />
              </button>
              <button type="button" className={cn(BTN, 'px-2.5')} onClick={() => sceneRef.current?.zoom(1.25)} aria-label="Zoom out">
                <Minus className="size-4" aria-hidden />
              </button>
              <button type="button" className={BTN} onClick={() => sceneRef.current?.reset()}>
                <RotateCcw className="size-4" aria-hidden /> Reset view
              </button>
            </span>
          </div>
        )}
      </div>
      <figcaption className="mt-2 text-sm text-fg-muted">{caption}</figcaption>
    </figure>
  )
}
