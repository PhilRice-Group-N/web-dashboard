import { lazy, Suspense } from 'react'
import { TERRACE_PHOTO } from '@/lib/brand'
import { useInView } from './hooks'
import { Footer, PoweredBy, PublicHeader } from './PublicLayout'
// Each "wow" section is self-contained — delete the import + its line below to drop it.
import { LiveScanHero } from './sections/LiveScanHero'
import { PipelineScroll } from './sections/PipelineScroll'
import { BeforeAfter } from './sections/BeforeAfter'
import { GradeCalculator } from './sections/GradeCalculator'
import { DemoCta } from './sections/DemoCta'
import { RiceFall } from './sections/RiceFall'
// The fleet map pulls in the region shapes (~120 KB): download it only when the reader scrolls near it.
const LiveFleet = lazy(() => import('./sections/LiveFleet'))

function DeferredFleet() {
  const [ref, near] = useInView<HTMLDivElement>(0, '800px 0px')
  const placeholder = <div ref={near ? undefined : ref} className="h-[600px]" />
  return near ? (
    <Suspense fallback={placeholder}>
      <LiveFleet />
    </Suspense>
  ) : (
    placeholder
  )
}

const STATS = [
  ['Chalkiness first', 'Every kernel gets a chalky ratio, R_chalk; a sample reports its chalky % and mean R_chalk.'],
  ['RGB + 850 nm NIR', 'One NoIR camera captures each frame under white and near-infrared light, aligned into one image.'],
  ['Estimated PNS grade', 'Chalky, broken, discolored and red kernels against PNS/BAFS 290:2025 — an image-based estimate.'],
  ['Edge-first', 'Runs on a Raspberry Pi 5 without internet; results sync to the dashboard.'],
]

export default function LandingPage() {
  // Dark only: `dark` on the root overrides the saved theme for this page.
  return (
    <div className="dark min-h-dvh bg-bg text-fg [color-scheme:dark]">
      <PublicHeader overlay wide />

      {/* Hero — full screen; pulled up under the transparent header (-mt-14 / pt-14). svh avoids jumps when mobile URL bars collapse. */}
      <section className="dark relative -mt-14 flex min-h-[100svh] flex-col overflow-hidden bg-[#1a261f] pt-14">
        {/* The hero is always dark-themed (`dark` above) so its text stays readable on the photo. */}
        <img {...TERRACE_PHOTO} alt="" className="absolute inset-0 size-full object-cover object-bottom" fetchPriority="high" />
        {/* Brand forest over the whole photo at 80%, edge to edge. */}
        <div className="absolute inset-0 bg-[#1e3326]/80" aria-hidden />
        {/* Fades into the black of "How it works" below. */}
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-black" aria-hidden />
        <div className="relative mx-auto my-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-8 pb-10 sm:px-6 md:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div>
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
        {/* On the photo, so the first screen is one picture instead of ending in a solid strip. */}
        <PoweredBy />
      </section>

      <RiceFall>
        <PipelineScroll />
        <BeforeAfter />
        <GradeCalculator />
        <DeferredFleet />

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
      </RiceFall>
      <Footer />
    </div>
  )
}
