import { PARTS } from '@/features/landing/about/parts'
import { cn } from '@/lib/utils'

/** Register side panel: the prototype's main components (same list as the About page). */
export function PrototypeParts({ className }: { className?: string }) {
  return (
    <section className={cn('rounded-xl border border-white/10 bg-white/[0.04] p-5', className)} aria-labelledby="prototype-parts-title">
      <h2 id="prototype-parts-title" className="text-[11px] font-semibold tracking-[0.12em] text-gold uppercase">
        Inside the GrainVision prototype
      </h2>
      <ol className="mt-4 grid gap-x-6 gap-y-3 xl:grid-cols-2">
        {PARTS.map((p) => (
          <li key={p.n} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-forest">{p.n}</span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-forest-fg">{p.label}</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-forest-fg/65">{p.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
