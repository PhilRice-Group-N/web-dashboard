import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, ClipboardCheck, Cpu, type LucideIcon } from 'lucide-react'
import { GrainCrop, GrainImage } from '@/components/GrainImage'
import { ChalkPct, GradeBadge } from '@/components/grade'
import { Progress } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, THRESHOLDS } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { CHALKY_THRESHOLD, isBorderline } from '@/lib/chalkiness'
import { DEMO_KERNELS, DEMO_SAMPLE, DEMO_WHOLE, useReducedMotion } from '../hooks'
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
      <div className="relative h-full">
        <div className="absolute inset-0 overflow-hidden rounded-2xl">
          <GrainImage kernels={DEMO_KERNELS} seed={s.seed} mode="rgb" />
        </div>
        <div className="absolute right-4 bottom-4 w-1/3 overflow-hidden rounded-xl border-2 border-white/80 shadow-xl">
          <div className="aspect-square">
            <GrainImage kernels={DEMO_KERNELS} seed={s.seed} mode="nir" />
          </div>
          <div className="bg-black/70 px-2 py-1 text-[10px] font-semibold text-white">850 nm NIR</div>
        </div>
        <span className="absolute top-4 left-4 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white uppercase">RGB</span>
      </div>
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
          <GrainImage kernels={DEMO_KERNELS} wholeLength={DEMO_WHOLE} seed={s.seed} mode="chalky" />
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
            <span className="eyebrow">Scan result</span>
            {s.grade && <GradeBadge grade={s.grade} est />}
          </div>
          <div className="eyebrow mt-2">Kernels near the {CHALKY_THRESHOLD.toFixed(2)} cut-off</div>
          <div className="grid grid-cols-3 gap-2">
            {low.map((d, i) => (
              <div key={d.kernel} className="overflow-hidden rounded-lg border border-border">
                <div className="aspect-[2/1]">
                  <GrainCrop kernel={d} seed={s.seed} mode="chalky" wholeLength={DEMO_WHOLE} />
                </div>
                <div className="flex items-center justify-between px-2 py-1.5 text-[10px]">
                  <span>{(d.r_chalk ?? 0) >= CHALKY_THRESHOLD ? 'chalky' : 'clear'}</span>
                  <span className={cn('rounded px-1 font-geist tabular-nums', i === 0 ? 'bg-primary text-primary-fg' : 'bg-muted')}>R {(d.r_chalk ?? 0).toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-[11px] text-primary">
            <ClipboardCheck className="size-3.5" /> Per-kernel JSON / CSV export · threshold sweep 0.40–0.60
          </div>
        </div>
      )
    },
  },
]

/** Spans only, so it can sit inside the step buttons. */
function StepText({ step, active = true }: { step: Step; active?: boolean }) {
  return (
    <span className={cn('block transition-opacity duration-300', active ? 'opacity-100' : 'opacity-40 group-hover:opacity-70')}>
      <span className="eyebrow flex items-center gap-2">
        <span className="rounded bg-muted px-1.5 py-0.5 text-fg">{step.n}</span> {step.label}
      </span>
      <span className="mt-2 flex items-center gap-2 font-serif text-xl">
        <step.icon className="size-4" /> {step.title}
      </span>
      <span className="mt-1.5 block max-w-md text-sm leading-relaxed text-fg-muted">{step.body}</span>
    </span>
  )
}

/** Scroll height each step gets on desktop. */
const STEP_VH = 70

const HEAD = (
  <SectionHead
    eyebrow="How it works"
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
      <section id="how" className="bg-surface">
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
    <section id="how" ref={ref} className="relative bg-surface" style={{ height: `${STEPS.length * STEP_VH + 40}vh` }}>
      <div className="sticky top-14 flex h-[calc(100svh-3.5rem)] items-center">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-6 md:grid-cols-[1fr_1.1fr]">
          <div>
            {HEAD}
            <ol className="space-y-6 border-l-2 border-border pl-5">
              {STEPS.map((st, i) => (
                <li key={st.n} className="relative">
                  <span
                    className={cn(
                      'absolute top-1 -left-[27px] size-3 rounded-full border-2 transition-colors duration-300',
                      i <= active ? 'border-primary bg-primary' : 'border-border bg-surface',
                    )}
                  />
                  <button type="button" onClick={() => goTo(i)} aria-current={i === active ? 'step' : undefined} className="group block w-full rounded-md text-left">
                    <StepText step={st} active={i === active} />
                  </button>
                </li>
              ))}
            </ol>
            <div className="mt-6 h-1 w-full max-w-md overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-[width] duration-150" style={{ width: `${progress * 100}%` }} />
            </div>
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
