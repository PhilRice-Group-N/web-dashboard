import { ArrowDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { onAnchor } from './hooks'
import { Footer, PublicHeader, Section, SectionHead } from './PublicLayout'
import { ContactTeam } from './about/ContactTeam'
import { PrototypeSection } from './about/Prototype'
import { ResearchDesign } from './about/ResearchDesign'
import { TeamHero } from './about/TeamHero'
import { TeamSystemMap } from './about/TeamSystemMap'
// "How it came together" strip is parked in ./about/BehindTheScenes.tsx — re-add <BehindTheScenes /> to bring it back.

/** From the concept proposal. Add the thesis adviser here once confirmed. */
const PARTNERS = [
  { kind: 'Host institution', name: 'DA-PhilRice Central Experiment Station', role: 'NCT Rice Quality Laboratory, Science City of Muñoz, Nueva Ecija' },
  { kind: 'Research collaborators', name: 'Intra-PhilRice', role: 'Reference evaluation and pilot deployment to regional stations' },
  { kind: 'Predecessor project', name: 'CIT-U dual-spectrum rice grain prototype', role: 'The Raspberry Pi NoIR system this project continues' },
]

export default function AboutPage() {
  // Dark only: `dark` on the root overrides the saved theme for this page.
  return (
    <div className="dark min-h-dvh bg-bg text-fg [color-scheme:dark]">
      <PublicHeader wide />
      <section className="bg-bg">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.2fr] md:py-20">
          <div>
            <h1 className="font-serif text-5xl leading-none sm:text-6xl">About Us</h1>
            <p className="mt-4 font-serif text-2xl leading-snug text-primary sm:text-3xl">Objective rice chalkiness, kernel by kernel</p>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-fg-muted">
              GrainVision is a thesis project continuing CIT-U’s dual-spectrum prototype: a low-cost RGB-NIR device that measures chalkiness for rice quality evaluation at
              PhilRice.
            </p>
            <Button asChild className="mt-6">
              <a href="#contact" onClick={onAnchor}>
                Contact us <ArrowDown />
              </a>
            </Button>
          </div>
          <TeamHero />
        </div>
      </section>
      <Section>
        <SectionHead title="Partners in research and validation" body="Where the system is evaluated, who validates it against human evaluators, and the work it builds on." />
        <dl className="grid gap-8 md:grid-cols-3 md:gap-10">
          {PARTNERS.map((p) => (
            <div key={p.name} className="border-t-2 border-gold pt-4">
              <dt className="label-muted">{p.kind}</dt>
              <dd className="mt-2 font-serif text-xl leading-snug">{p.name}</dd>
              <dd className="mt-1 text-sm leading-relaxed text-fg-muted">{p.role}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <ResearchDesign />

      <PrototypeSection />

      <Section id="team">
        <SectionHead
          kicker="Our team"
          title="The people behind the platform"
          body="Five people, four parts — from the device and the AI model to the API and the dashboard. See who builds what."
        />
        <TeamSystemMap />
      </Section>

      <ContactTeam />
      <Footer />
    </div>
  )
}
