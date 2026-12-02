/**
 * PNS/BAFS 290:2025 milled rice grading — "strictest factor prevails".
 * Each factor is compared against the maximum % by weight allowed per grade;
 * the final grade is the worst grade reached by any factor (the limiting factor).
 */

export const GRADES = ['premium', 'g1', 'g2', 'g3', 'g4', 'g5', 'off'] as const
export type Grade = (typeof GRADES)[number]

export const FACTORS = ['broken', 'chalky', 'brewers', 'discolored', 'red'] as const
export type Factor = (typeof FACTORS)[number]

export const GRADE_LABEL: Record<Grade, string> = {
  premium: 'Premium',
  g1: 'Grade no. 1',
  g2: 'Grade no. 2',
  g3: 'Grade no. 3',
  g4: 'Grade no. 4',
  g5: 'Grade no. 5',
  off: 'Off-Grade',
}

export const GRADE_SHORT: Record<Grade, string> = {
  premium: 'Premium',
  g1: 'Grade 1',
  g2: 'Grade 2',
  g3: 'Grade 3',
  g4: 'Grade 4',
  g5: 'Grade 5',
  off: 'Off',
}

export const GRADE_COLOR: Record<Grade, string> = {
  premium: 'var(--grade-premium)',
  g1: 'var(--grade-1)',
  g2: 'var(--grade-2)',
  g3: 'var(--grade-3)',
  g4: 'var(--grade-4)',
  g5: 'var(--grade-5)',
  off: 'var(--grade-off)',
}

export const FACTOR_LABEL: Record<Factor, string> = {
  broken: 'Broken grains',
  chalky: 'Chalky',
  brewers: "Brewer's",
  discolored: 'Discolored',
  red: 'Red kernels',
}

export const FACTOR_SHORT: Record<Factor, string> = {
  broken: 'broken',
  chalky: 'chalky',
  brewers: 'brewers',
  discolored: 'discolored',
  red: 'red',
}

/** Max % by weight allowed for each grade (PNS/BAFS 290:2025, Table 2). Off-grade has no limit. */
export const THRESHOLDS: Record<Exclude<Grade, 'off'>, Record<Factor, number>> = {
  premium: { broken: 5, chalky: 4, brewers: 0.1, discolored: 0.5, red: 1 },
  g1: { broken: 10, chalky: 5, brewers: 0.2, discolored: 0.7, red: 2 },
  g2: { broken: 15, chalky: 7, brewers: 0.4, discolored: 1, red: 4 },
  g3: { broken: 25, chalky: 9, brewers: 0.6, discolored: 3, red: 5 },
  g4: { broken: 35, chalky: 12, brewers: 1, discolored: 5, red: 6 },
  g5: { broken: 45, chalky: 15, brewers: 2, discolored: 8, red: 7 },
}

export type FactorValues = Record<Factor, number>

export const gradeIndex = (g: Grade) => GRADES.indexOf(g)

/** Best grade a single factor value qualifies for. */
export function gradeForFactor(factor: Factor, value: number): Grade {
  for (const g of GRADES) {
    if (g === 'off') return 'off'
    if (value <= THRESHOLDS[g][factor]) return g
  }
  return 'off'
}

export interface GradingResult {
  grade: Grade
  limitingFactor: Factor | null
  perFactor: Record<Factor, Grade>
}

export function gradeSample(values: FactorValues): GradingResult {
  const perFactor = Object.fromEntries(FACTORS.map((f) => [f, gradeForFactor(f, values[f])])) as Record<Factor, Grade>
  let grade: Grade = 'premium'
  let limitingFactor: Factor | null = null
  for (const f of FACTORS) {
    if (gradeIndex(perFactor[f]) > gradeIndex(grade)) {
      grade = perFactor[f]
      limitingFactor = f
    }
  }
  return { grade, limitingFactor, perFactor }
}

/** Grade one step better than `g` (used to show "how far above limit" a factor is). */
export function nextBetterGrade(g: Grade): Exclude<Grade, 'off'> | null {
  const i = gradeIndex(g)
  return i <= 0 ? null : (GRADES[i - 1] as Exclude<Grade, 'off'>)
}
