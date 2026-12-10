import { useState } from 'react'
import { ChevronsLeftRight } from 'lucide-react'
import { GrainImage } from '@/components/GrainImage'
import { LABEL_COLOR } from '@/components/grade'
import { kernelLabel } from '@/lib/chalkiness'
import { DEMO_KERNELS, DEMO_SAMPLE, DEMO_WHOLE } from '../hooks'
import { Section, SectionHead } from '../PublicLayout'

/** Drag (or arrow-key) slider comparing the raw capture with the model's annotated output. */
export function BeforeAfter() {
  const [pos, setPos] = useState(50)
  const s = DEMO_SAMPLE
  const labels = [...new Set(DEMO_KERNELS.map((k) => kernelLabel(k, DEMO_WHOLE)))]

  return (
    // Dark band: the capture is shot on black, so the slider reads like a lightbox here and breaks up the light sections around it.
    <Section tone="dark">
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <SectionHead
            dark
            eyebrow="See what the model sees"
            title="Every kernel, accounted for"
            body="Drag the handle to compare the raw capture with the model’s output. Each kernel is outlined and classed, and rice kernels get a chalky ratio (R_chalk) — the share of the kernel that is chalky."
          />
          <ul className="flex flex-wrap gap-2">
            {labels.map((l) => (
              <li key={l} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] capitalize">
                <span className="size-2 rounded-sm" style={{ background: LABEL_COLOR[l] }} /> {l}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative aspect-square w-full overflow-hidden rounded-2xl shadow-[0_24px_50px_-20px_rgba(20,35,26,0.45)] select-none">
          <GrainImage kernels={DEMO_KERNELS} wholeLength={DEMO_WHOLE} seed={s.seed} mode="outlines" />
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
            <GrainImage kernels={DEMO_KERNELS} seed={s.seed} mode="rgb" />
          </div>
          <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white uppercase">
            Raw capture
          </span>
          <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-[#c7f09a] uppercase">
            Model output
          </span>
          {/* handle */}
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.5)]" style={{ left: `${pos}%` }}>
            <span className="absolute top-1/2 left-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-forest shadow-lg">
              <ChevronsLeftRight className="size-5" />
            </span>
          </div>
          {/* Native range input = mouse, touch and keyboard support for free. */}
          <input
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={pos}
            onChange={(e) => setPos(+e.target.value)}
            aria-label="Compare raw capture and model output"
            className="absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
          />
        </div>
      </div>
    </Section>
  )
}
