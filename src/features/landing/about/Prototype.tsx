import { cn } from '@/lib/utils'
import { Section, SectionHead } from '../PublicLayout'

/**
 * Real photo of the hardware prototype. Drop it in public/about/ and set the path here
 * (landscape, ~1600×1200 JPG). Until then the blueprint drawing is shown on its own.
 */
const PROTOTYPE_PHOTO: string | null = null

const PARTS = [
  { n: '1', label: 'Touchscreen', body: 'Operator starts a session and sees the result on the device.' },
  { n: '2', label: 'Dual cameras', body: 'One white-LED camera and one infrared camera capture the same tray.' },
  { n: '3', label: 'Lighting', body: 'Switchable white and infrared LEDs give consistent, shadow-free images.' },
  { n: '4', label: 'Sample tray', body: 'Grains are spread on black felt at a fixed distance from the cameras.' },
  { n: '5', label: 'Raspberry Pi', body: 'Captures, uploads to the API and shows the grade — no lab PC needed.' },
]

/** Line-art "blueprint" of the capture rig with numbered callouts matching PARTS. Purely illustrative. */
export function PrototypeBlueprint({ compact = false, className }: { compact?: boolean; className?: string }) {
  const stroke = compact ? '#c7d6c2' : 'currentColor'
  const label = (n: string, x: number, y: number) =>
    compact ? null : (
      <g>
        <circle cx={x} cy={y} r="11" fill="var(--gold)" />
        <text x={x} y={y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#1e3326" fontFamily="Inter, sans-serif">
          {n}
        </text>
      </g>
    )
  return (
    <svg viewBox="0 0 400 300" className={cn('h-full w-full', compact && 'bg-[#1e3326]', className)} role="img" aria-label="Blueprint drawing of the GrainVision capture rig">
      {/* blueprint grid */}
      <g stroke={stroke} strokeOpacity="0.08">
        {Array.from({ length: 19 }, (_, i) => (
          <line key={`v${i}`} x1={(i + 1) * 20} x2={(i + 1) * 20} y1="0" y2="300" />
        ))}
        {Array.from({ length: 14 }, (_, i) => (
          <line key={`h${i}`} y1={(i + 1) * 20} y2={(i + 1) * 20} x1="0" x2="400" />
        ))}
      </g>
      <g fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        {/* enclosure */}
        <rect x="90" y="40" width="170" height="210" rx="10" />
        {/* camera mount + two lenses */}
        <rect x="130" y="58" width="90" height="26" rx="5" />
        <circle cx="155" cy="71" r="8" />
        <circle cx="195" cy="71" r="8" />
        {/* LED strips */}
        <line x1="104" y1="100" x2="104" y2="170" strokeDasharray="3 5" />
        <line x1="246" y1="100" x2="246" y2="170" strokeDasharray="3 5" />
        {/* light cone */}
        <path d="M150 80 L118 190 M200 80 L232 190" strokeOpacity="0.4" strokeDasharray="2 4" />
        {/* tray */}
        <rect x="112" y="190" width="126" height="16" rx="3" />
        {/* grains on tray */}
        {[130, 148, 166, 184, 202, 220].map((x, i) => (
          <ellipse key={x} cx={x} cy="198" rx="6" ry="2.6" transform={`rotate(${(i % 3) * 25 - 20} ${x} 198)`} fill={compact ? '#c9a45c' : 'var(--gold)'} stroke="none" />
        ))}
        {/* Pi board under tray */}
        <rect x="130" y="216" width="90" height="24" rx="3" />
        <path d="M140 222h10M140 228h18M196 222h14v12h-14z" />
        {/* touchscreen on the side */}
        <rect x="280" y="110" width="90" height="62" rx="6" />
        <rect x="288" y="118" width="74" height="46" rx="2" strokeOpacity="0.5" />
        <path d="M260 141 H280" />
        <path d="M300 152 l10 -10 l10 6 l14 -16" strokeOpacity="0.6" />
      </g>
      {label('1', 325, 98)}
      {label('2', 175, 46)}
      {label('3', 90, 135)}
      {label('4', 262, 198)}
      {label('5', 110, 240)}
    </svg>
  )
}

export function PrototypeSection() {
  return (
    <Section tone="sand" id="prototype">
      <SectionHead
        eyebrow="The prototype"
        title="Lab-grade inspection in a small box"
        body="A low-cost capture rig built around a Raspberry Pi: two cameras, controlled lighting and a fixed tray, so every image is taken the same way."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className={cn('grid gap-4', PROTOTYPE_PHOTO && 'sm:grid-cols-2')}>
          {PROTOTYPE_PHOTO && (
            <div className="overflow-hidden rounded-2xl shadow-lg">
              <img src={PROTOTYPE_PHOTO} alt="GrainVision hardware prototype" className="aspect-[4/3] h-full w-full object-cover" loading="lazy" />
            </div>
          )}
          <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-surface text-fg shadow-sm">
            <PrototypeBlueprint />
          </div>
        </div>
        <ol className="space-y-3">
          {PARTS.map((p) => (
            <li key={p.n} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-forest">{p.n}</span>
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
