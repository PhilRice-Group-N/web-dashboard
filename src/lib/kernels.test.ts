import { describe, expect, it } from 'vitest'
import goldenFixture from '@/api/__fixtures__/kernel-v1-golden-provisional.json'
import type { GrainClass, KernelRecord } from '@/api/runs'
import type { KernelClass } from '@/api/types'
import { isBroken, wholeKernelLength } from './chalkiness'
import { mapGrainClass, toAppKernel } from './kernels'

const golden = goldenFixture.record as unknown as KernelRecord

describe('mapGrainClass', () => {
  it.each<[GrainClass, KernelClass]>([
    ['milled_grain', 'rice'],
    ['discolored', 'discolored'],
    ['red', 'red'],
    ['paddy_admixture', 'paddy'],
    ['foreign_matter', 'foreign'],
  ])('maps %s to %s', (serverClass, appClass) => {
    expect(mapGrainClass(serverClass)).toBe(appClass)
  })
})

describe('toAppKernel', () => {
  it('converts the backend 48-field golden kernel fixture into an app Kernel', () => {
    expect(Object.keys(golden)).toHaveLength(48)
    const [height_px, width_px] = golden.grain_mask_rle.size
    const kernel = toAppKernel(golden, { width_px, height_px })

    expect(kernel).toEqual({
      kernel: 1,
      pair: 0,
      cls: 'rice',
      confidence: 0.94,
      r_chalk: 0.5,
      length_mm: 5,
      width_mm: 2,
      x: 10 / 64,
      y: 20 / 64,
      w: 5 / 64,
      h: 2 / 64,
      angle: 0,
    })
  })

  it('normalizes pixel boxes using pair width_px and height_px independently and keeps the pair index', () => {
    const rec: KernelRecord = { ...golden, kernel_index: 7, bbox_xyxy_px: [128, 72, 384, 216] }
    const kernel = toAppKernel(rec, { width_px: 1280, height_px: 720, pair: 2 })

    expect(kernel.kernel).toBe(7)
    expect(kernel.pair).toBe(2)
    expect(kernel.x).toBeCloseTo(0.1)
    expect(kernel.y).toBeCloseTo(0.1)
    expect(kernel.w).toBeCloseTo(0.2)
    expect(kernel.h).toBeCloseTo(0.2)
  })

  it('preserves exact zero r_chalk on valid kernels and keeps null on invalid or excluded kernels', () => {
    const clear: KernelRecord = {
      ...golden,
      chalky_pixels: 0,
      chalky_component_count: 0,
      r_chalk: 0,
      is_chalky_at_050: false,
      is_exact_zero: true,
      exploratory_severity_band: 'trace_or_clear',
      is_borderline_040_060: false,
    }
    expect(toAppKernel(clear, { width_px: 64, height_px: 64 }).r_chalk).toBe(0)

    const invalid: KernelRecord = {
      ...golden,
      measurement_validity: 'invalid_geometry',
      invalid_reason: 'empty_mask',
      grain_pixels: 0,
      chalky_pixels: null,
      chalky_component_count: null,
      r_chalk: null,
      is_chalky_at_050: null,
      is_exact_zero: null,
      exploratory_severity_band: null,
      is_borderline_040_060: null,
      clipped_chalk_rle: null,
    }
    expect(toAppKernel(invalid, { width_px: 64, height_px: 64 }).r_chalk).toBeNull()

    const excluded: KernelRecord = {
      ...invalid,
      grain_class: 'paddy_admixture',
      is_eligible_for_chalkiness: false,
      measurement_validity: 'excluded_class',
      invalid_reason: 'excluded_class',
    }
    const paddy = toAppKernel(excluded, { width_px: 64, height_px: 64 })
    expect(paddy.cls).toBe('paddy')
    expect(paddy.r_chalk).toBeNull()
  })

  it('keeps null length_mm and width_mm when calibration is invalid and defaults null confidence to 0', () => {
    const uncalibrated: KernelRecord = {
      ...golden,
      calibration_valid: false,
      px_per_mm: null,
      length_mm: null,
      width_mm: null,
      confidence_grain: null,
    }
    const kernel = toAppKernel(uncalibrated, { width_px: 64, height_px: 64 })
    expect(kernel.length_mm).toBeNull()
    expect(kernel.width_mm).toBeNull()
    expect(kernel.confidence).toBe(0)
    expect(wholeKernelLength([kernel])).toBe(0)
    expect(isBroken(kernel, 0)).toBe(false)
  })

  it('rejects non-positive or non-finite pair dimensions', () => {
    expect(() => toAppKernel(golden, { width_px: 0, height_px: 64 })).toThrow(RangeError)
    expect(() => toAppKernel(golden, { width_px: 64, height_px: -1 })).toThrow(RangeError)
    expect(() => toAppKernel(golden, { width_px: Number.NaN, height_px: 64 })).toThrow(RangeError)
    expect(() => toAppKernel(golden, { width_px: 64, height_px: Number.POSITIVE_INFINITY })).toThrow(RangeError)
  })
})
