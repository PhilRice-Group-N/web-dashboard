import { lazy, Suspense } from 'react'
import { ChevronDown } from 'lucide-react'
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
      <PublicHeader overlay wide />

      {/* Hero — full screen; pulled up under the transparent header (-mt-14 / pt-14). svh avoids jumps when mobile URL bars collapse. */}
      <section className="dark relative -mt-14 flex min-h-[100svh] items-center overflow-hidden bg-[#1a261f] pt-14">
        {/* The hero is always dark-themed (`dark` above) so its text stays readable on the photo. */}
        <img src="/landing/terraces.webp" alt="" className="absolute inset-0 size-full object-cover" fetchPriority="high" />
        {/* Brand forest over the whole photo at 20%, edge to edge. */}
        <div className="absolute inset-0 bg-[#1e3326]/20" aria-hidden />
        {/* Short fade under the transparent header, so the logo and menu stay readable where the photo is bright (phones crop to the terraces). */}
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#1e3326]/60 to-transparent" aria-hidden />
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
          <div className="relative isolate">
            {/* Soft shadow behind the copy only, so it stays readable on the bright terraces without darkening the photo. */}
            <div className="absolute -inset-x-12 -inset-y-10 -z-10 rounded-[50%] bg-[#1e3326]/60 blur-3xl" aria-hidden />
            <div className="eyebrow anim-hero-in mb-4">RGB-NIR · Chalkiness · NCT &amp; PNS/BAFS 290:2025</div>
            <h1 className="anim-hero-in font-serif text-[2.85rem] leading-[0.95] tracking-tight text-fg sm:text-[3.5625rem] lg:text-[4.275rem]" style={{ animationDelay: '80ms' }}>
              Automated Rice Quality Analysis
            </h1>
            <p className="anim-hero-in mt-5 max-w-md text-[0.83rem] leading-relaxed text-fg/85" style={{ animationDelay: '160ms' }}>
              Measure chalkiness kernel by kernel with a low-cost RGB-NIR edge device — consistent, objective results for seed testing and quality labs, with an estimated PNS grade
              alongside.
            </p>
          </div>
          <div className="anim-hero-in mx-auto w-[95%]" style={{ animationDelay: '200ms' }}>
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
