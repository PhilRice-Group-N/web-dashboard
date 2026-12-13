import { describe, expect, it } from 'vitest'
import type { Kernel } from '@/api/types'
import { CHALKY_THRESHOLD, chalkiness, estimateGrade, estimatedFactors, hasMeasuredLength, isBorderline, isBroken, kernelLabel, sweep, wholeKernelLength } from './chalkiness'
import { FACTORS, gradeSample } from './grading'

let n = 0
const k = (over: Partial<Kernel>): Kernel => ({
  kernel: ++n,
  pair: 0,
  cls: 'rice',
  confidence: 0.9,
  r_chalk: 0,
  length_mm: 6.4,
  width_mm: 2,
  x: 0,
  y: 0,
  w: 0.05,
  h: 0.03,
  angle: 0,
  ...over,
})

describe('chalkiness', () => {
  it('counts a kernel as chalky at exactly R_chalk = 0.50 and not just below', () => {
    const s = chalkiness([k({ r_chalk: 0.5 }), k({ r_chalk: 0.4999 }), k({ r_chalk: 0.1 }), k({ r_chalk: 0.9 })])
    expect(s.threshold).toBe(CHALKY_THRESHOLD)
    expect(s.chalky_count).toBe(2)
    expect(s.kernel_count).toBe(4)
    expect(s.count_chalky_pct).toBe(50)
    expect(s.mean_r_chalk).toBeCloseTo((0.5 + 0.4999 + 0.1 + 0.9) / 4)
    expect(s.borderline_count).toBe(2)
  })

  it('excludes paddy and foreign matter from the kernel count and the mean', () => {
    const s = chalkiness([k({ r_chalk: 0.8 }), k({ r_chalk: 0 }), k({ cls: 'paddy', r_chalk: null }), k({ cls: 'foreign', r_chalk: null })])
    expect(s.kernel_count).toBe(2)
    expect(s.count_chalky_pct).toBe(50)
    expect(s.mean_r_chalk).toBeCloseTo(0.4)
  })

  it('excludes rice kernels with null r_chalk from count, percentage, mean and borderline while keeping exact zero', () => {
    const s = chalkiness([k({ r_chalk: 0.6 }), k({ r_chalk: 0 }), k({ r_chalk: null }), k({ cls: 'discolored', r_chalk: null }), k({ cls: 'red', r_chalk: null })])
    expect(s.kernel_count).toBe(2)
    expect(s.chalky_count).toBe(1)
    expect(s.count_chalky_pct).toBe(50)
    expect(s.mean_r_chalk).toBeCloseTo(0.3)
    expect(s.borderline_count).toBe(1)

    expect(chalkiness([k({ r_chalk: null }), k({ cls: 'discolored', r_chalk: null })])).toMatchObject({
      kernel_count: 0,
      chalky_count: 0,
      count_chalky_pct: 0,
      mean_r_chalk: 0,
      borderline_count: 0,
    })
  })

  it('handles an empty run without dividing by zero', () => {
    expect(chalkiness([])).toMatchObject({ kernel_count: 0, count_chalky_pct: 0, mean_r_chalk: 0 })
  })

  it('sweeps 0.40–0.60 in 0.01 steps and never increases as the cut-off rises', () => {
    const kernels = [0.38, 0.41, 0.45, 0.5, 0.55, 0.59, 0.61, 0.9].map((r) => k({ r_chalk: r }))
    const out = sweep(kernels)
    expect(out).toHaveLength(21)
    expect(out[0]!.threshold).toBe(0.4)
    expect(out.at(-1)!.threshold).toBe(0.6)
    for (let i = 1; i < out.length; i++) expect(out[i]!.count_chalky_pct).toBeLessThanOrEqual(out[i - 1]!.count_chalky_pct)
    expect(out.find((p) => p.threshold === 0.5)!.count_chalky_pct).toBe(chalkiness(kernels).count_chalky_pct)
  })

  it('marks 0.40–0.60 inclusive as borderline', () => {
    expect([0.39, 0.4, 0.5, 0.6, 0.61, null].map(isBorderline)).toEqual([false, true, true, true, false, false])
  })
})

describe('broken estimate', () => {
  it('uses the 75th-percentile rice length as whole-kernel reference and ignores paddy', () => {
    const kernels = [6, 6.2, 6.4, 6.6, 3].map((l) => k({ length_mm: l })).concat(k({ cls: 'paddy', length_mm: 9, r_chalk: null }))
    expect(wholeKernelLength(kernels)).toBe(6.4)
  })

  it('counts a kernel shorter than 50% of whole length as broken', () => {
    const whole = 6.4
    expect(isBroken(k({ length_mm: 3.19 }), whole)).toBe(true)
    expect(isBroken(k({ length_mm: 3.2 }), whole)).toBe(false)
    expect(isBroken(k({ length_mm: 4.7 }), whole)).toBe(false)
    expect(isBroken(k({ cls: 'foreign', length_mm: 2 }), whole)).toBe(false)
  })

  it('leaves unmeasured (null length_mm) rice kernels out of wholeKernelLength and never marks them broken', () => {
    const measured = [6, 6.2, 6.4, 6.6, 3].map((l) => k({ length_mm: l }))
    const unmeasured = Array.from({ length: 10 }, () => k({ length_mm: null, width_mm: null }))

    expect(wholeKernelLength(unmeasured)).toBe(0)
    expect(wholeKernelLength([...measured, ...unmeasured])).toBe(wholeKernelLength(measured))
    expect(isBroken(k({ length_mm: null }), 6.4)).toBe(false)
  })

  it('reports whether any rice kernel has a measured length and ignores paddy and foreign matter', () => {
    expect(hasMeasuredLength([])).toBe(false)
    expect(hasMeasuredLength([k({ length_mm: null }), k({ cls: 'paddy', length_mm: 9, r_chalk: null }), k({ cls: 'foreign', length_mm: 3, r_chalk: null })])).toBe(false)
    expect(hasMeasuredLength([k({ length_mm: null }), k({ length_mm: 6.2 })])).toBe(true)
  })
})

describe('estimated PNS grade', () => {
  it('has no brewers factor', () => {
    expect(FACTORS).toEqual(['chalky', 'broken', 'discolored', 'red'])
  })

  it('builds count-based factor percentages from the kernels', () => {
    // 20 rice kernels: 2 chalky, 1 discolored, 1 red, 4 short (broken); plus paddy that must not count.
    const kernels = [
      ...Array.from({ length: 12 }, () => k({})),
      k({ r_chalk: 0.7 }),
      k({ r_chalk: 0.55 }),
      k({ cls: 'discolored' }),
      k({ cls: 'red' }),
      ...Array.from({ length: 4 }, () => k({ length_mm: 3 })),
      k({ cls: 'paddy', r_chalk: null, length_mm: 9 }),
    ]
    expect(estimatedFactors(kernels)).toEqual({ chalky: 10, broken: 20, discolored: 5, red: 5 })
    expect(estimateGrade(kernels)).toEqual(gradeSample({ chalky: 10, broken: 20, discolored: 5, red: 5 }))
    // chalky 10 → G4 (≤ 12), discolored 5 → G4 (≤ 5): the worst factor sets Grade 4.
    expect(estimateGrade(kernels).grade).toBe('g4')
  })

  it('grades a clean sample Premium', () => {
    expect(estimateGrade(Array.from({ length: 40 }, () => k({ r_chalk: 0.05 }))).grade).toBe('premium')
  })
})

describe('kernel labels', () => {
  it('labels by class first, then chalky, then broken', () => {
    expect(kernelLabel(k({ cls: 'red', r_chalk: 0.9 }), 6.4)).toBe('red')
    expect(kernelLabel(k({ r_chalk: 0.6, length_mm: 3 }), 6.4)).toBe('chalky')
    expect(kernelLabel(k({ r_chalk: 0.1, length_mm: 3 }), 6.4)).toBe('broken')
    expect(kernelLabel(k({ r_chalk: 0.45 }), 6.4, 0.4)).toBe('chalky')
    expect(kernelLabel(k({ r_chalk: 0.45 }), 6.4)).toBe('clear')
  })
})
