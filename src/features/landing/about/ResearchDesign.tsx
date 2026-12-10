import { Fragment, type ReactNode } from 'react'
import { onAnchor } from '../hooks'
import { Section } from '../PublicLayout'
import { RESEARCH } from './research'

/** Renders "… damage [1]." with [n] as a superscript link to the matching reference. */
function Cited({ text }: { text: string }) {
  const parts = text.split(/(\[\d+\])/)
  return (
    <>
      {parts.map((part, i) => {
        const m = /^\[(\d+)\]$/.exec(part)
        if (!m) return <Fragment key={i}>{part}</Fragment>
        return (
          <sup key={i}>
            <a href={`#ref-${m[1]}`} onClick={onAnchor} className="text-gold no-underline hover:underline" aria-label={`Reference ${m[1]}`}>
              [{m[1]}]
            </a>
          </sup>
        )
      })}
    </>
  )
}

/** One ruled row of the research front matter: the label in the margin, the content at reading measure. */
function Row({ label, children, as: Label = 'h3' }: { label: string; children: ReactNode; as?: 'h3' | 'p' }) {
  return (
    <div className="grid gap-3 border-t border-forest-fg/15 py-8 sm:py-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <Label className="text-sm text-gold lg:pt-1.5">{label}</Label>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** About page: the study's title, research problem, objectives and references, set like a thesis's front matter. */
export function ResearchDesign() {
  return (
    <Section tone="dark" id="research">
      <Row label="Thesis title" as="p">
        <h2 className="max-w-5xl font-serif text-3xl leading-[1.15] text-balance [overflow-wrap:break-word] sm:text-4xl lg:text-[2.75rem]">{RESEARCH.title}</h2>
      </Row>

      <Row label="Research problem">
        <div className="max-w-[68ch] space-y-5 text-base leading-relaxed text-forest-fg/85">
          {RESEARCH.problem.map((para, i) => (
            <p key={i}>
              <Cited text={para} />
            </p>
          ))}
        </div>
      </Row>

      <Row label="Objectives">
        <p className="text-sm text-forest-fg/60">General objective</p>
        <p className="mt-2 max-w-[44ch] font-serif text-2xl leading-snug sm:text-[1.75rem]">{RESEARCH.generalObjective}</p>
        <p className="mt-10 text-sm text-forest-fg/60">Specific objectives</p>
        <ol className="mt-3 max-w-[68ch]">
          {RESEARCH.specificObjectives.map((o) => (
            <li key={o.code} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2 border-t border-forest-fg/10 py-4 first:border-0 first:pt-0">
              <span className="font-serif text-lg leading-snug text-gold">{o.code}</span>
              <span className="text-base leading-relaxed text-forest-fg/85">{o.text}</span>
            </li>
          ))}
        </ol>
      </Row>

      <Row label="References">
        <ol className="max-w-[80ch] space-y-3 text-sm text-forest-fg/70">
          {RESEARCH.references.map((r) => (
            <li key={r.n} id={`ref-${r.n}`} className="grid scroll-mt-24 grid-cols-[2rem_minmax(0,1fr)] leading-relaxed">
              <span className="tabular-nums">[{r.n}]</span>
              <span className="min-w-0">
                {r.text} Available:{' '}
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-gold [overflow-wrap:anywhere] underline underline-offset-2 hover:no-underline">
                  {r.url}
                </a>
              </span>
            </li>
          ))}
        </ol>
      </Row>
    </Section>
  )
}
