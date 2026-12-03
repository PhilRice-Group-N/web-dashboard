import { useState } from 'react'
import { Check, Copy, Mail } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useInView } from '../hooks'
import { Section, SectionHead } from '../PublicLayout'
import { DuotonePhoto } from './DuotonePhoto'
import { TEAM } from './team'

/** Contact section (#contact). Cards slide in when the section scrolls into view. */
export function ContactTeam() {
  const [ref, inView] = useInView<HTMLDivElement>(0.2)
  const [copied, setCopied] = useState<string | null>(null)

  const copy = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email)
      setCopied(email)
      setTimeout(() => setCopied((c) => (c === email ? null : c)), 1600)
    } catch {
      /* clipboard blocked — the mailto link still works */
    }
  }

  return (
    <Section id="contact" tone="sand">
      <SectionHead
        eyebrow="Contact us"
        title="Get in touch with the team"
        body="Questions about the project, a pilot at your facility, or the research? Reach any of us directly."
      />
      <div ref={ref} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TEAM.map((m, i) => (
          <div
            key={m.email}
            className={cn('flex items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm', inView ? 'anim-slide-down' : 'opacity-0')}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            {m.photo && <DuotonePhoto src={m.photo} alt="" focus={m.focus} className="size-14 shrink-0 rounded-lg" />}
            <div className="min-w-0 flex-1">
              <div className="font-serif text-base leading-tight">
                {m.name} <span className="text-fg-muted">{m.surname}</span>
              </div>
              <div className="text-[11px] text-fg-muted">{m.blurb}</div>
              <a href={`mailto:${m.email}`} className="mt-1 block truncate text-xs font-medium text-primary hover:underline">
                {m.email}
              </a>
            </div>
            <div className="flex shrink-0 flex-col gap-1">
              <a href={`mailto:${m.email}`} className="flex size-8 items-center justify-center rounded-md hover:bg-muted" aria-label={`Email ${m.name}`}>
                <Mail className="size-4" />
              </a>
              <button
                type="button"
                onClick={() => copy(m.email)}
                className="flex size-8 items-center justify-center rounded-md hover:bg-muted"
                aria-label={`Copy ${m.name}'s email`}
              >
                {copied === m.email ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}
              </button>
            </div>
          </div>
        ))}
      </div>
    </Section>
  )
}
