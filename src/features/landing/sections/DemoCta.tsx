import { Link } from '@tanstack/react-router'
import { ArrowRight, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BRAND } from '@/lib/brand'

export function DemoCta() {
  return (
    <section className="bg-bg">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-10 text-primary-fg sm:px-12 sm:py-14">
          <div className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-white/10" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 right-40 size-48 rounded-full bg-gold/30" aria-hidden />
          <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="font-serif text-3xl leading-tight sm:text-4xl">Want a {BRAND.name} device at your facility?</h2>
              <p className="mt-3 max-w-xl text-sm opacity-85">
                We’re evaluating GrainVision at the DA-PhilRice Central Experiment Station, with regional station pilots planned. Tell us about your workflow and we’ll set up a
                demo.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="gold" size="lg" caps>
                <a href={`mailto:${BRAND.email}?subject=${encodeURIComponent(`${BRAND.name} demo request`)}`}>
                  <Mail /> Request a demo
                </a>
              </Button>
              <Button asChild size="lg" caps className="border border-white/30 bg-transparent hover:bg-white/10">
                <Link to="/docs">
                  Read the docs <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
