import { lazy, Suspense } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { BotanicalPattern } from '@/components/illustrations'
import { Button } from '@/components/ui/button'
import { onAnchor } from './hooks'
import { Footer, PoweredBy, PublicHeader } from './PublicLayout'
// Each "wow" section is self-contained — delete the import + its line below to drop it.
import { LiveScanHero } from './sections/LiveScanHero'
import { PipelineScroll } from './sections/PipelineScroll'
import { BeforeAfter } from './sections/BeforeAfter'
import { GradeCalculator } from './sections/GradeCalculator'
import { DemoCta } from './sections/DemoCta'
// The fleet map pulls in the region shapes (~120 KB) — load it only when the page needs it.
const LiveFleet = lazy(() => import('./sections/LiveFleet'))

const STATS = [
  ['Chalkiness first', 'Every kernel gets a chalky ratio, R_chalk; a sample reports its chalky % and mean R_chalk.'],
  ['RGB + 850 nm NIR', 'One NoIR camera captures each frame under white and near-infrared light, aligned into one image.'],
  ['Estimated PNS grade', 'Chalky, broken, discolored and red kernels against PNS/BAFS 290:2025 — an image-based estimate.'],
  ['Edge-first', 'Runs on a Raspberry Pi 5 without internet; results sync to the dashboard.'],
]

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <PublicHeader overlay />

      {/* Hero — full screen; pulled up under the transparent header (-mt-14 / pt-14). svh avoids jumps when mobile URL bars collapse. */}
      <section className="relative -mt-14 flex min-h-[100svh] items-center overflow-hidden bg-[#efe9d8] pt-14 dark:bg-[#1a261f]">
        <BotanicalPattern className="absolute inset-0 h-full w-full text-[#a9b48a] opacity-60 dark:text-[#3a5040]" />
        <a
          href="#how"
          onClick={onAnchor}
          className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-[10px] font-semibold tracking-[0.12em] text-fg-muted uppercase hover:text-fg sm:flex"
          aria-label="Scroll to How it works"
        >
          Scroll
          <ChevronDown className="size-4 animate-bounce" />
        </a>
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-8 pb-16 sm:px-6 md:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div>
            <div className="eyebrow anim-hero-in mb-4">RGB-NIR · Chalkiness · NCT &amp; PNS/BAFS 290:2025</div>
            <h1 className="anim-hero-in font-serif text-5xl leading-[0.95] tracking-tight text-fg sm:text-6xl lg:text-7xl" style={{ animationDelay: '80ms' }}>
              Automated Rice Quality Analysis
            </h1>
            <p className="anim-hero-in mt-5 max-w-md text-sm leading-relaxed text-fg-muted" style={{ animationDelay: '160ms' }}>
              Measure chalkiness kernel by kernel with a low-cost RGB-NIR edge device — consistent, objective results for seed testing and quality labs, with an estimated PNS grade
              alongside.
            </p>
            <div className="anim-hero-in mt-7 flex flex-wrap items-center gap-3" style={{ animationDelay: '240ms' }}>
              <Button asChild caps>
                <Link to="/register">Get started</Link>
              </Button>
              <Button asChild variant="ghost" caps>
                <a href="#how" onClick={onAnchor}>
                  See how it works <ArrowRight />
                </a>
              </Button>
            </div>
          </div>
          <div className="anim-hero-in" style={{ animationDelay: '200ms' }}>
            <LiveScanHero />
          </div>
        </div>
      </section>

      <PoweredBy />
      <PipelineScroll />
      <BeforeAfter />
      <GradeCalculator />
      <Suspense fallback={<div className="h-[600px] bg-surface" />}>
        <LiveFleet />
      </Suspense>

      <section className="bg-forest-2">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {STATS.map(([t, b]) => (
            <div key={t}>
              <div className="font-serif text-2xl text-gold">{t}</div>
              <p className="mt-2 text-xs leading-relaxed text-forest-fg/75">{b}</p>
            </div>
          ))}
        </div>
      </section>

      <DemoCta />
      <Footer />
    </div>
  )
}
