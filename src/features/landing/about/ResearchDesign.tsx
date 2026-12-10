import { Fragment } from 'react'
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

/** About page: the study's title, research problem, objectives and references. */
export function ResearchDesign() {
  return (
    <Section tone="dark" id="research" wide>
      <div className="mb-10 max-w-6xl">
        <div className="eyebrow mb-3 !text-gold">Research design</div>
        <h2 className="font-serif text-2xl leading-snug sm:text-3xl lg:text-[2.1rem]">{RESEARCH.title}</h2>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <h3 className="font-serif text-xl text-gold">Research problem</h3>
          <div className="mt-4 space-y-4 text-sm leading-relaxed text-forest-fg/85">
            {RESEARCH.problem.map((para, i) => (
              <p key={i}>
                <Cited text={para} />
              </p>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-serif text-xl text-gold">Objectives</h3>
          <div className="mt-4 rounded-xl border border-white/10 bg-forest p-5">
            <div className="text-[11px] font-semibold tracking-[0.12em] text-forest-fg/60 uppercase">General objective</div>
            <p className="mt-2 font-serif text-lg leading-relaxed">{RESEARCH.generalObjective}</p>
          </div>
          <div className="mt-5 text-[11px] font-semibold tracking-[0.12em] text-forest-fg/60 uppercase">Specific objectives</div>
          <ol className="mt-3 space-y-3">
            {RESEARCH.specificObjectives.map((o) => (
              <li key={o.code} className="flex gap-3 text-sm leading-relaxed text-forest-fg/85">
                <span className="mt-0.5 h-6 shrink-0 rounded-md bg-gold px-2 text-[11px] leading-6 font-bold text-forest">{o.code}</span>
                <span>{o.text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="mt-10 border-t border-white/10 pt-5">
        <div className="text-[11px] font-semibold tracking-[0.12em] text-forest-fg/60 uppercase">References</div>
        <ol className="mt-2 space-y-1 text-xs text-forest-fg/70">
          {RESEARCH.references.map((r) => (
            <li key={r.n} id={`ref-${r.n}`} className="flex scroll-mt-24 gap-3 leading-relaxed">
              <span className="shrink-0 tabular-nums">[{r.n}]</span>
              <span className="min-w-0">
                {r.text} Available:{' '}
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-gold [overflow-wrap:anywhere] underline-offset-2 hover:underline">
                  {r.url}
                </a>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  )
}
