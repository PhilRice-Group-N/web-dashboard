import { Quote } from 'lucide-react'
import { Badge, Card } from '@/components/ui/primitives'
import { Button } from '@/components/ui/button'
import { RiceTerraces } from '@/components/illustrations'
import { BRAND } from '@/lib/brand'
import { Footer, PoweredBy, PublicHeader, Section, SectionHead } from './PublicLayout'

const PARTNERS = [
  { kind: 'Collaborator', n: '01', name: 'Team Member Name', role: 'Role / Title' },
  { kind: 'Adviser', n: '02', name: 'Team Member Name', role: 'Role / Title' },
]
const TEAM = ['01', '02', '03', '04']

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-bg">
      <PublicHeader tone="light" />
      <section className="bg-bg">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.2fr] md:py-20">
          <div>
            <Badge tone="gold" className="mb-5 uppercase">
              About us
            </Badge>
            <h1 className="font-serif text-4xl leading-tight sm:text-5xl">AI-Powered Rice Quality Analytics</h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-fg-muted">
              We build affordable tools that bring laboratory-grade rice inspection to every mill, cooperative and field station in the country.
            </p>
            <Button asChild caps className="mt-6">
              <a href={`mailto:${BRAND.email}`}>Contact us</a>
            </Button>
          </div>
          <div className="overflow-hidden rounded-lg bg-[#93a877]">
            <RiceTerraces className="aspect-[16/10] w-full" />
          </div>
        </div>
      </section>
      <PoweredBy />

      <Section>
        <SectionHead
          eyebrow="Collaborators"
          title="Partners in research and validation"
          body="Researchers and advisers who helped validate the grading pipeline against manual inspection."
        />
        <div className="grid gap-4 md:grid-cols-2">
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

      <Section tone="dark">
        <SectionHead
          dark
          eyebrow="Core philosophy"
          title="Practical AI for real-world grain evaluation"
          body="Models that run on inexpensive hardware, explain their decisions, and let people correct them."
        />
        <div className="flex gap-4 rounded-lg bg-forest p-6">
          <Quote className="size-6 shrink-0 text-gold" />
          <p className="font-serif text-lg leading-relaxed sm:text-xl">
            Every grade should be traceable to the kernels that produced it — and every kernel should be reviewable by a human.
          </p>
        </div>
      </Section>

      <Section>
        <SectionHead eyebrow="Our team" title="The people behind the platform" body="Engineers and researchers building GrainVision." />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {TEAM.map((n) => (
            <Card key={n} className="overflow-hidden">
              <div className="flex aspect-square items-center justify-center bg-surface-2 font-serif text-sm text-fg-muted">{n}</div>
              <div className="p-4">
                <div className="font-serif text-base">Team Member Name</div>
                <div className="text-xs text-fg-muted">Role / Title</div>
              </div>
            </Card>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-border pt-8 sm:flex-row sm:items-center">
          <p className="text-sm text-fg-muted">Want to pilot a device at your facility? We’d love to hear from you.</p>
          <Button asChild variant="outline" caps>
            <a href={`mailto:${BRAND.email}`}>Contact us</a>
          </Button>
        </div>
      </Section>
      <Footer />
    </div>
  )
}
