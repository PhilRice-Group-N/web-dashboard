import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, ClipboardCheck, Cpu, type LucideIcon } from 'lucide-react'
import { KernelGlyph } from '@/components/KernelGlyph'
import { ChalkPct, GradeBadge } from '@/components/grade'
import { Progress } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, THRESHOLDS } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { CHALKY_THRESHOLD, isBorderline } from '@/lib/chalkiness'
import { useReducedMotion } from '../hooks'
import { DEMO_KERNELS, DEMO_SAMPLE } from '../sample'
import { SamplePhoto } from '../SamplePhoto'
import { SectionHead } from '../PublicLayout'

interface Step {
  n: string
  label: string
  title: string
  icon: LucideIcon
  body: string
  visual: () => ReactNode
}

const s = DEMO_SAMPLE

const STEPS: Step[] = [
  {
    n: '01',
    label: 'Capture',
    title: 'Visible and near-infrared, one frame',
    icon: Camera,
    body: 'Kernels move under a single NoIR camera on the Raspberry Pi. Each frame is captured under white light and again under 850 nm NIR, then the two are aligned into one RGB-NIR image.',
    visual: () => (
      <figure className="relative h-full overflow-hidden rounded-2xl border border-white/10 bg-black">
        <img src="/landing/prototype-still.webp" alt="3D model of the prototype: a hopper feeds a conveyor through the camera box" className="size-full object-contain" />
        <figcaption className="absolute top-4 left-4 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white">3D model of the prototype</figcaption>
        <div className="absolute right-3 bottom-3 w-1/4 overflow-hidden rounded-lg border border-white/60">
          <div className="aspect-square">
            <SamplePhoto />
          </div>
          <div className="bg-black/70 px-2 py-1 text-[10px] font-semibold text-white">What it captures</div>
        </div>
      </figure>
    ),
  },
  {
    n: '02',
    label: 'Measure',
    title: 'Every kernel measured',
    icon: Cpu,
    body: 'A segmentation model outlines each kernel and its chalky region. The chalky ratio R_chalk decides whether a kernel is chalky (≥ 0.50); the sample gets a chalky % and an estimated PNS grade.',
    visual: () => (
      <div className="relative h-full">
        <div className="absolute inset-0 overflow-hidden rounded-2xl">
          <SamplePhoto mode="chalky" />
          <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white">Illustrative results</span>
        </div>
        {s.factors && s.chalk && (
          <div className="absolute right-4 bottom-4 left-4 space-y-2 rounded-xl bg-surface/95 p-3 shadow-xl backdrop-blur sm:left-auto sm:w-64">
            <div className="flex items-baseline justify-between text-[11px]">
              <span className="font-semibold">Chalky kernels</span>
              <ChalkPct pct={s.chalk.count_chalky_pct} className="font-geist text-sm" />
            </div>
            {FACTORS.slice(1).map((f) => (
              <div key={f} className="grid grid-cols-[72px_1fr_44px] items-center gap-2 text-[11px]">
                <span>{FACTOR_LABEL[f].replace(' grains', '')}</span>
                <Progress value={(s.factors![f] / THRESHOLDS.g5[f]) * 100} color={s.limitingFactor === f ? 'var(--gold)' : 'var(--grade-2)'} />
                <span className="text-right font-geist tabular-nums">{s.factors![f].toFixed(1)}%</span>
              </div>
            ))}
          </div>
        )}
      </div>
    ),
  },
  {
    n: '03',
    label: 'Review',
    title: 'Results you can check',
    icon: ClipboardCheck,
    body: 'Results land in the dashboard: chalky %, mean R_chalk and the borderline kernels near the cut-off, with every kernel exportable for analysis and comparison against human evaluators.',
    visual: () => {
      const low = DEMO_KERNELS.filter((k) => isBorderline(k.r_chalk))
        .concat(DEMO_KERNELS.filter((k) => (k.r_chalk ?? 0) > 0.6))
        .slice(0, 3)
      return (
        <div className="flex h-full flex-col justify-center gap-3 rounded-2xl bg-surface p-5 shadow-inner">
          <div className="flex items-center justify-between">
            <span className="label-muted">Scan result</span>
            {s.grade && <GradeBadge grade={s.grade} est />}
          </div>
          <div className="label-muted mt-2">Kernels near the {CHALKY_THRESHOLD.toFixed(2)} cut-off</div>
          <div className="grid grid-cols-3 gap-2">
            {low.map((d, i) => (
              <div key={d.kernel} className="overflow-hidden rounded-lg border border-border">
                <div className="aspect-[2/1]">
                  <SamplePhoto mode="chalky" viewBox={`${d.cx - 40} ${d.cy - 20} 80 40`} />
                </div>
                <div className="flex items-center justify-between px-2 py-1.5 text-[10px]">
                  <span>{(d.r_chalk ?? 0) >= CHALKY_THRESHOLD ? 'chalky' : 'clear'}</span>
                  <span className={cn('rounded px-1 font-geist tabular-nums', i === 0 ? 'bg-primary text-primary-fg' : 'bg-muted')}>R {(d.r_chalk ?? 0).toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-[11px] text-primary">
            <ClipboardCheck className="size-3.5" /> Per-kernel JSON and CSV export, threshold sweep 0.40–0.60
          </div>
        </div>
      )
    },
  },
]

/** With `onSelect`, the label and title become a button that jumps to the step; the body stays outside it so the button's name is short. */
function StepText({ step, active = true, onSelect }: { step: Step; active?: boolean; onSelect?: () => void }) {
  const head = (
    <>
      <span className="label-muted block">
        Step {Number(step.n)} of {STEPS.length}: {step.label}
      </span>
      <span className="mt-2 flex items-center gap-2 font-serif text-xl">
        <step.icon className="size-4" aria-hidden /> {step.title}
      </span>
    </>
  )
  return (
    <div className={cn('transition-opacity duration-300', active ? 'opacity-100' : 'opacity-40 hover:opacity-70')}>
      {onSelect ? (
        <button type="button" onClick={onSelect} aria-current={active ? 'step' : undefined} className="block w-full rounded-md text-left">
          {head}
        </button>
      ) : (
        head
      )}
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-fg-muted">{step.body}</p>
    </div>
  )
}

/** Scroll height each step gets on desktop. */
const STEP_VH = 70

const HEAD = (
  <SectionHead
    kicker="How it works"
    title="From kernel to grade"
    body="Three steps take a handful of rice from the tray to a standards-based grade — no manual counting, no subjective judgement."
  />
)

export function PipelineScroll() {
  const wide = useMediaQuery('(min-width: 768px)')
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!wide || reduce) return
    const onScroll = () => {
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const total = r.height - window.innerHeight
      setProgress(Math.min(1, Math.max(0, -r.top / Math.max(1, total))))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [wide, reduce])

  // Phones / reduced motion: plain stacked steps.
  if (!wide || reduce) {
    return (
      <section id="how" className="bg-black">
        <div className="mx-auto max-w-7xl space-y-10 px-4 py-14 sm:px-6">
          {HEAD}
          {STEPS.map((st) => (
            <div key={st.n} className="space-y-4">
              <StepText step={st} />
              <div className="aspect-square max-h-[420px] w-full">{st.visual()}</div>
            </div>
          ))}
        </div>
      </section>
    )
  }

  const active = Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length))
  /** Jump to a step: scroll to just inside its slice of the section. */
  const goTo = (i: number) => {
    const el = ref.current
    if (!el) return
    const total = el.offsetHeight - window.innerHeight
    const top = el.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + ((i + 0.15) / STEPS.length) * total, behavior: 'smooth' })
  }
  return (
    <section id="how" ref={ref} className="relative bg-black" style={{ height: `${STEPS.length * STEP_VH + 40}vh` }}>
      <div className="sticky top-14 flex h-[calc(100svh-3.5rem)] items-center">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-6 md:grid-cols-[1fr_1.1fr]">
          <div>
            {HEAD}
            {/* Each step's marker is a kernel whose chalky share fills as you scroll through that step. */}
            <ol className="space-y-6">
              {STEPS.map((st, i) => (
                <li key={st.n} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-4">
                  <KernelGlyph r={progress * STEPS.length - i} className={cn('mt-0.5 transition-colors duration-300', i <= active ? 'text-primary' : 'text-fg-muted/60')} />
                  <StepText step={st} active={i === active} onSelect={() => goTo(i)} />
                </li>
              ))}
            </ol>
          </div>
          <div className="relative aspect-square max-h-[min(560px,calc(100svh-8rem))] w-full justify-self-center">
            {STEPS.map((st, i) => (
              <div
                key={st.n}
                className={cn(
                  'absolute inset-0 transition-[opacity,transform] duration-500 ease-out',
                  i === active ? 'scale-100 opacity-100' : 'pointer-events-none scale-[0.97] opacity-0',
                )}
                aria-hidden={i !== active}
              >
                {st.visual()}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
