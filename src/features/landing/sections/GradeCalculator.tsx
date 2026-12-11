import { useState } from 'react'
import { GradeBadge, GradeLadder } from '@/components/grade'
import { Card, Chip } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, GRADE_COLOR, GRADE_LABEL, THRESHOLDS, gradeSample, type Factor, type FactorValues } from '@/lib/grading'
import { Section, SectionHead } from '../PublicLayout'

/** Uses the exact same grading code as the dashboard (src/lib/grading.ts), so results always match. */
const PRESETS: { name: string; values: FactorValues }[] = [
  { name: 'Premium sample', values: { broken: 3.2, chalky: 2.1, discolored: 0.2, red: 0.4 } },
  { name: 'Typical market rice', values: { broken: 12.5, chalky: 4.6, discolored: 0.6, red: 1.2 } },
  { name: 'Chalky batch', values: { broken: 6, chalky: 10.4, discolored: 0.4, red: 0.8 } },
  { name: 'Off-grade', values: { broken: 48, chalky: 8, discolored: 4, red: 3 } },
]

const STEP: Record<Factor, number> = { broken: 0.5, chalky: 0.1, discolored: 0.1, red: 0.1 }
const MAX = Object.fromEntries(FACTORS.map((f) => [f, +(THRESHOLDS.g5[f] * 1.25).toFixed(2)])) as Record<Factor, number>

export function GradeCalculator() {
  const [values, setValues] = useState<FactorValues>(PRESETS[1]!.values)
  const result = gradeSample(values)

  return (
    <Section id="grader" tone="sand">
      <SectionHead
        kicker="Try the grader: an estimated PNS/BAFS 290:2025 grade"
        title="The strictest factor decides the grade"
        body="Move the sliders to see how the national standard grades a sample. Each factor qualifies for its own grade — the final grade is the worst of them. GrainVision estimates these percentages by kernel count from images; the standard itself grades by weight."
      />
      <div className="mb-5 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <Chip key={p.name} active={FACTORS.every((f) => values[f] === p.values[f])} onClick={() => setValues(p.values)}>
            {p.name}
          </Chip>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="space-y-5 p-5">
          {FACTORS.map((f) => {
            const g = result.perFactor[f]
            const limiting = result.limitingFactor === f
            return (
              <div key={f}>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label htmlFor={`calc-${f}`} className="font-semibold">
                    {FACTOR_LABEL[f]} {limiting && <span className="ml-1 rounded bg-gold/20 px-1.5 py-0.5 text-[10px] font-medium">limiting</span>}
                  </label>
                  <span className="flex items-center gap-2">
                    <span className="font-geist font-semibold tabular-nums">{values[f].toFixed(STEP[f] < 0.1 ? 2 : 1)}%</span>
                    <GradeBadge grade={g} short />
                  </span>
                </div>
                <input
                  id={`calc-${f}`}
                  type="range"
                  min={0}
                  max={MAX[f]}
                  step={STEP[f]}
                  value={values[f]}
                  onChange={(e) => setValues({ ...values, [f]: +e.target.value })}
                  className="h-2 w-full cursor-pointer"
                  style={{ accentColor: GRADE_COLOR[g] }}
                />
                <div className="mt-1 flex justify-between text-[10px] text-fg-muted">
                  <span>0%</span>
                  <span>Premium ≤ {THRESHOLDS.premium[f]}%</span>
                  <span>Grade 5 ≤ {THRESHOLDS.g5[f]}%</span>
                </div>
              </div>
            )
          })}
        </Card>

        <Card className="flex flex-col justify-between gap-6 p-5 lg:sticky lg:top-20 lg:self-start">
          <div>
            <div className="label-muted">Estimated grade</div>
            <div
              key={result.grade}
              className="anim-rise mt-2 font-serif text-5xl leading-none"
              style={{ color: `color-mix(in oklab, ${GRADE_COLOR[result.grade]} 80%, var(--fg))` }}
            >
              {GRADE_LABEL[result.grade]}
            </div>
            <p className="mt-3 text-sm text-fg-muted">
              {result.limitingFactor ? (
                <>
                  Limited by <b className="text-fg">{FACTOR_LABEL[result.limitingFactor].toLowerCase()}</b> at {values[result.limitingFactor].toFixed(2)}%.
                </>
              ) : (
                'Every factor is within Premium limits.'
              )}
            </p>
          </div>
          <div>
            <div className="label-muted mb-2">Grade ladder</div>
            <GradeLadder current={result.grade} />
          </div>
          <p className="text-[11px] text-fg-muted">
            On the device, chalky comes from each kernel’s R_chalk (≥ 0.50) and broken from kernel length (under half a whole kernel). Brewers are not measured. This is an
            estimate, not an official grade.
          </p>
        </Card>
      </div>
    </Section>
  )
}
