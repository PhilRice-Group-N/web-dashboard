import { Link } from '@tanstack/react-router'
import { Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BRAND } from '@/lib/brand'

export function DemoCta() {
  return (
    <section className="bg-bg">
      {/* From xl the rice pile lands under this text, on the footer's top edge, so leave it room. */}
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 xl:pb-[190px]">
        <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="font-serif text-3xl leading-tight sm:text-4xl">Want a {BRAND.name} device at your facility?</h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-fg-muted">
              We’re evaluating GrainVision at the DA-PhilRice Central Experiment Station, with regional station pilots planned. Tell us about your workflow and we’ll set up a demo.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href={`mailto:${BRAND.email}?subject=${encodeURIComponent(`${BRAND.name} demo request`)}`}>
                <Mail /> Request a demo
              </a>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/docs">Read the docs</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
