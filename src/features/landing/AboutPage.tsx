import { ArrowDown } from 'lucide-react'
import { Card } from '@/components/ui/primitives'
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
  { kind: 'Host institution', n: '01', name: 'DA-PhilRice Central Experiment Station', role: 'NCT Rice Quality Laboratory, Science City of Muñoz, Nueva Ecija' },
  { kind: 'Research collaborators', n: '02', name: 'Intra-PhilRice', role: 'Reference evaluation and pilot deployment to regional stations' },
  { kind: 'Predecessor project', n: '03', name: 'CIT-U dual-spectrum rice grain prototype', role: 'The Raspberry Pi NoIR system this project continues' },
]

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <PublicHeader tone="light" />
      <section className="bg-bg">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.2fr] md:py-20">
          <div>
            <h1 className="font-serif text-5xl leading-none sm:text-6xl">About Us</h1>
            <p className="mt-4 font-serif text-2xl leading-snug text-primary sm:text-3xl">Objective rice chalkiness, kernel by kernel</p>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-fg-muted">
              GrainVision is a thesis project continuing CIT-U’s dual-spectrum prototype: a low-cost RGB-NIR device that measures chalkiness for rice quality evaluation at
              PhilRice.
            </p>
            <Button asChild caps className="mt-6">
              <a href="#contact" onClick={onAnchor}>
                Contact us <ArrowDown />
              </a>
            </Button>
          </div>
          <TeamHero />
        </div>
      </section>
      <Section>
        <SectionHead
          eyebrow="Collaborators"
          title="Partners in research and validation"
          body="Where the system is evaluated, who validates it against human evaluators, and the work it builds on."
        />
        <div className="grid gap-4 md:grid-cols-3">
          {PARTNERS.map((p) => (
            <Card key={p.n} className="p-5">
              <div className="eyebrow">{p.kind}</div>
              <div className="mt-4 flex size-12 items-center justify-center rounded-full bg-muted font-serif text-sm">{p.n}</div>
              <div className="mt-4 font-serif text-lg">{p.name}</div>
              <div className="text-xs text-fg-muted">{p.role}</div>
            </Card>
          ))}
        </div>
      </Section>

      <ResearchDesign />

      <PrototypeSection />

      <Section id="team">
        <SectionHead
          eyebrow="Our team"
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
