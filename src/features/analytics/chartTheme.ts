import { GRADES, GRADE_COLOR, GRADE_SHORT } from '@/lib/grading'

export const chartTooltip = {
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    fontSize: 12,
    color: 'var(--fg)',
    boxShadow: '0 6px 20px rgba(0,0,0,0.08)',
  },
  labelStyle: { color: 'var(--fg-muted)', marginBottom: 4 },
  itemStyle: { color: 'var(--fg)' },
}

export const axisProps = {
  tick: { fontSize: 10, fill: 'var(--fg-muted)' },
  axisLine: false,
  tickLine: false,
} as const

/** Categorical palette (from the operator/variety chart in Figma). */
export const SERIES_COLORS = ['var(--grade-premium)', 'var(--grade-3)', 'var(--grade-2)', 'var(--grade-4)', 'var(--info)', 'var(--grade-5)']

export const GRADE_SERIES = GRADES.map((g) => ({ key: g, name: GRADE_SHORT[g], color: GRADE_COLOR[g] }))
