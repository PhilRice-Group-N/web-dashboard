import type { Kernel, KernelClass } from '@/api/types'
import { chalkiness, estimatedFactors, wholeKernelLength } from '@/lib/chalkiness'
import { gradeSample } from '@/lib/grading'

/**
 * The landing page's demo sample: a real capture from the early prototype (`public/landing/sample.webp`).
 * The grain positions are traced from the photo. The classes and R_chalk values are MOCK, labelled by eye while
 * the model output is pending, so the page says "illustrative". Replace `ROWS` with the model's results.
 */
export const SAMPLE_PHOTO = '/landing/sample.webp'
export const SAMPLE_SIZE = 640
/** Rough scale of the capture, only so lengths read like millimetres; the broken rule uses ratios. */
const MM_PER_PX = 0.125

// [centre x, centre y, length, width (photo px), angle (degrees), class, R_chalk]
type Row = [number, number, number, number, number, KernelClass, number | null]
const ROWS: Row[] = [
  [115, 110, 54, 17, 39, 'rice', 0.14],
  [179, 112, 47, 15, 42, 'rice', 0.09],
  [245, 132, 72, 15, -86, 'paddy', null],
  [288, 137, 44, 29, 56, 'foreign', null],
  [339, 102, 48, 15, 10, 'rice', 0.57],
  [390, 144, 49, 17, 38, 'rice', 0.07],
  [406, 123, 38, 30, -69, 'foreign', null],
  [459, 148, 52, 16, -86, 'rice', 0.11],
  [518, 121, 39, 20, 23, 'rice', 0.18],
  [69, 180, 61, 11, -18, 'foreign', null],
  [140, 195, 48, 15, 65, 'rice', 0.12],
  [203, 197, 58, 20, 80, 'paddy', null],
  [322, 199, 49, 15, -9, 'rice', 0.74],
  [502, 231, 50, 17, 65, 'rice', 0.16],
  [549, 180, 53, 13, 52, 'rice', 0.41],
  [83, 250, 37, 14, -35, 'rice', 0.08],
  [160, 266, 62, 19, -13, 'paddy', null],
  [222, 306, 21, 20, 47, 'foreign', null],
  [294, 276, 56, 20, -64, 'paddy', null],
  [342, 313, 56, 17, -65, 'rice', 0.33],
  [392, 273, 64, 19, -23, 'paddy', null],
  [406, 305, 53, 17, -46, 'rice', 0.1],
  [465, 279, 57, 17, -40, 'paddy', null],
  [569, 296, 45, 17, -67, 'rice', 0.13],
  [74, 364, 47, 14, 44, 'rice', 0.52],
  [135, 354, 46, 16, -73, 'rice', 0.68],
  [175, 383, 33, 17, -54, 'rice', 0.62],
  [290, 362, 43, 15, -75, 'discolored', 0.05],
  [403, 363, 51, 16, 40, 'rice', 0.08],
  [499, 328, 50, 14, 89, 'rice', 0.29],
  [552, 377, 57, 19, -76, 'paddy', null],
  [69, 469, 36, 16, -2, 'rice', 0.38],
  [127, 446, 43, 15, -59, 'rice', 0.46],
  [234, 436, 41, 12, -21, 'rice', 0.06],
  [278, 426, 41, 14, 46, 'rice', 0.07],
  [342, 425, 51, 15, -61, 'discolored', 0.04],
  [397, 456, 53, 16, -54, 'rice', 0.12],
  [494, 409, 44, 18, -25, 'rice', 0.86],
  [157, 533, 47, 13, 42, 'rice', 0.22],
  [234, 554, 48, 15, -34, 'rice', 0.09],
  [236, 480, 48, 15, -70, 'discolored', 0.05],
  [314, 509, 53, 15, -36, 'rice', 0.08],
  [337, 558, 48, 17, 41, 'discolored', 0.11],
  [398, 532, 39, 12, -56, 'discolored', 0.06],
  [452, 519, 43, 18, 64, 'rice', 0.27],
  [499, 496, 45, 17, -81, 'rice', 0.19],
  [535, 552, 49, 16, -34, 'rice', 0.1],
  [112, 565, 36, 14, -35, 'rice', 0.12],
]

export type SampleKernel = Kernel & { cx: number; cy: number; len: number; wid: number; deg: number }

export const DEMO_KERNELS: SampleKernel[] = ROWS.map(([cx, cy, len, wid, deg, cls, r_chalk], i) => {
  const rad = (deg * Math.PI) / 180
  const w = Math.abs(len * Math.cos(rad)) + Math.abs(wid * Math.sin(rad))
  const h = Math.abs(len * Math.sin(rad)) + Math.abs(wid * Math.cos(rad))
  return {
    kernel: i + 1,
    pair: 0,
    cls,
    confidence: 1,
    r_chalk,
    length_mm: +(len * MM_PER_PX).toFixed(2),
    width_mm: +(wid * MM_PER_PX).toFixed(2),
    x: (cx - w / 2) / SAMPLE_SIZE,
    y: (cy - h / 2) / SAMPLE_SIZE,
    w: w / SAMPLE_SIZE,
    h: h / SAMPLE_SIZE,
    angle: deg,
    cx,
    cy,
    len,
    wid,
    deg,
  }
})

export const DEMO_WHOLE = wholeKernelLength(DEMO_KERNELS)

const factors = estimatedFactors(DEMO_KERNELS)
const { grade, limitingFactor } = gradeSample(factors)
export const DEMO_SAMPLE = { chalk: chalkiness(DEMO_KERNELS), factors, grade, limitingFactor }
