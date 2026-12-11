import { ModelViewer } from '@/features/docs/prototype/ModelViewer'
import { Section, SectionHead } from '../PublicLayout'
import { PARTS } from './parts'

export function PrototypeSection() {
  return (
    <Section tone="sand" id="prototype">
      <SectionHead
        kicker="The prototype"
        title="Lab-grade inspection in a small box"
        body="A low-cost rig built around a Raspberry Pi 5: kernels flow from a hopper onto a conveyor and are imaged under white and near-infrared light inside a light-tight box."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <ModelViewer caption="The buttons hide the cover, the Pi and the screen, or pull the assembly apart." />
        <ol className="space-y-3">
          {PARTS.map((p) => (
            <li key={p.n} className="flex gap-3">
              <span className="w-4 shrink-0 font-serif text-sm text-fg-muted tabular-nums" aria-hidden>
                {p.n}
              </span>
              <div>
                <div className="text-sm font-semibold">{p.label}</div>
                <p className="text-xs leading-relaxed text-fg-muted">{p.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  )
}
