import type { Kernel } from '@/api/types'
import { FACTORS, gradeSample, type FactorValues, type GradingResult } from './grading'

/**
 * Chalkiness quantification (concept proposal; NCT Manual Chapter XVI criterion).
 *
 *   R_chalk = pixels(chalky mask ∩ grain mask) / pixels(grain mask)      per kernel
 *   a kernel is chalky when R_chalk ≥ 0.50 (the operational threshold)
 *   sample: chalky % by count = chalky kernels / rice kernels × 100, and mean R_chalk over rice kernels
 *
 * The threshold can be swept over [0.40, 0.60] for sensitivity analysis (api-server `/v1/runs/{id}/sweep`);
 * reported results always use 0.50. Paddy and foreign matter are not rice kernels and are excluded.
 */
export const CHALKY_THRESHOLD = 0.5
export const SWEEP_MIN = 0.4
export const SWEEP_MAX = 0.6
export const SWEEP_STEP = 0.01

/** Kernels whose R_chalk falls in the sweep range are borderline: small changes decide chalky vs not. */
export const isBorderline = (r: number | null) => r != null && r >= SWEEP_MIN && r <= SWEEP_MAX

/**
 * Broken kernels are not a model class; they are estimated from length. A rice kernel shorter than 50% of the
 * sample's whole-kernel reference length counts as broken (team decision, 2026-12-06). The reference is the
 * 75th-percentile length of the sample's measured rice kernels, which stays near whole-kernel length unless most of
 * the sample is broken. Unmeasured kernels (`length_mm === null`, e.g. uncalibrated runs) are left out of the
 * broken estimate.
 */
export const BROKEN_LENGTH_RATIO = 0.5

export const isRice = (k: Kernel) => k.cls !== 'paddy' && k.cls !== 'foreign'

/** True when at least one rice kernel has a measured length in mm (the capture had mm/px calibration). */
export const hasMeasuredLength = (kernels: Kernel[]) => kernels.some((k) => isRice(k) && k.length_mm != null)

export function wholeKernelLength(kernels: Kernel[]): number {
  const lengths = kernels
    .filter((k): k is Kernel & { length_mm: number } => isRice(k) && k.length_mm != null)
    .map((k) => k.length_mm)
    .sort((a, b) => a - b)
  if (!lengths.length) return 0
  return lengths[Math.min(lengths.length - 1, Math.floor(lengths.length * 0.75))]!
}

/** Cut-off rounded to 0.01 mm so floating-point noise (e.g. 4.800000000000001) never flips a kernel at the boundary. */
export const brokenCutoff = (wholeLength: number) => Math.round(wholeLength * BROKEN_LENGTH_RATIO * 100) / 100

export const isBroken = (k: Kernel, wholeLength: number) => isRice(k) && k.length_mm != null && wholeLength > 0 && k.length_mm < brokenCutoff(wholeLength)

export interface ChalkinessSummary {
  threshold: number
  kernel_count: number
  chalky_count: number
  count_chalky_pct: number
  mean_r_chalk: number
  borderline_count: number
}

export function chalkiness(kernels: Kernel[], threshold = CHALKY_THRESHOLD): ChalkinessSummary {
  const measured = kernels.filter((k): k is Kernel & { r_chalk: number } => isRice(k) && k.r_chalk != null)
  const chalky = measured.filter((k) => k.r_chalk >= threshold).length
  return {
    threshold,
    kernel_count: measured.length,
    chalky_count: chalky,
    count_chalky_pct: measured.length ? (chalky / measured.length) * 100 : 0,
    mean_r_chalk: measured.length ? measured.reduce((a, k) => a + k.r_chalk, 0) / measured.length : 0,
    borderline_count: measured.filter((k) => isBorderline(k.r_chalk)).length,
  }
}

/** Chalky % at every threshold step in the sweep range (what `/sweep?min=0.40&max=0.60&step=0.01` returns). */
export function sweep(kernels: Kernel[]) {
  // Step by integer index so thresholds are exact (repeated += 0.01 drifts to 0.5000000000000001).
  const steps = Math.round((SWEEP_MAX - SWEEP_MIN) / SWEEP_STEP)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const threshold = +(SWEEP_MIN + i * SWEEP_STEP).toFixed(2)
    return { threshold, count_chalky_pct: chalkiness(kernels, threshold).count_chalky_pct }
  })
}

/** Count-based factor percentages for the estimated PNS grade, at the operational threshold. */
export function estimatedFactors(kernels: Kernel[]): FactorValues {
  const rice = kernels.filter(isRice)
  const n = Math.max(1, rice.length)
  const whole = wholeKernelLength(kernels)
  const pct = (count: number) => +((count / n) * 100).toFixed(2)
  const v = {
    chalky: pct(rice.filter((k) => (k.r_chalk ?? 0) >= CHALKY_THRESHOLD).length),
    broken: pct(rice.filter((k) => isBroken(k, whole)).length),
    discolored: pct(rice.filter((k) => k.cls === 'discolored').length),
    red: pct(rice.filter((k) => k.cls === 'red').length),
  }
  return Object.fromEntries(FACTORS.map((f) => [f, v[f]])) as FactorValues
}

export const estimateGrade = (kernels: Kernel[]): GradingResult => gradeSample(estimatedFactors(kernels))

/** What a kernel is shown as: its model class, or chalky / broken / clear for ordinary rice kernels. */
export type KernelLabel = 'clear' | 'chalky' | 'broken' | 'discolored' | 'red' | 'paddy' | 'foreign'
export function kernelLabel(k: Kernel, wholeLength: number, threshold = CHALKY_THRESHOLD): KernelLabel {
  if (k.cls !== 'rice') return k.cls
  if ((k.r_chalk ?? 0) >= threshold) return 'chalky'
  return isBroken(k, wholeLength) ? 'broken' : 'clear'
}

/** Colour for an R_chalk value: clear (green) → borderline (gold) → chalky (coral). */
export function rChalkColor(r: number | null) {
  if (r == null) return '#8a8f86'
  if (r < SWEEP_MIN) return '#9ccf6a'
  if (r <= SWEEP_MAX) return '#e6b54a'
  return '#e0703f'
}

/** Model configurations compared in the thesis (four-way YOLO26n-seg experiment) and the two quantification methods. */
export const MODEL_CONFIG = {
  A: 'RGB only',
  B: 'NIR only',
  C: 'Dual-branch (separate RGB and NIR)',
  D: 'RGB-NIR early fusion',
} as const
export type ModelConfig = keyof typeof MODEL_CONFIG

export const METHOD = {
  end_to_end: 'End-to-end segmentation',
  two_stage: 'Two-stage (localisation + NIR thresholding)',
} as const
export type Method = keyof typeof METHOD

/** Registration quality from the ECC residual (pixels) between the visible and NIR frames. */
export const registrationQuality = (px: number) => (px <= 1 ? 'good' : px <= 2 ? 'fair' : 'poor')
