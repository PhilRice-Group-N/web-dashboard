import { describe, expect, it } from 'vitest'
import goldenFixture from '@/api/__fixtures__/kernel-v1-golden-provisional.json'
import type { KernelRecord } from '@/api/runs'
import { cropMask, decodeCocoRle } from './rle'

const golden = goldenFixture.record as unknown as KernelRecord

const activePixels = (mask: { height: number; width: number; data: Uint8Array }) => {
  const coords: [number, number][] = []
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if (mask.data[y * mask.width + x] === 1) coords.push([x, y])
    }
  }
  return coords
}

describe('decodeCocoRle', () => {
  it('decodes the backend golden grain_mask_rle and matches bbox_xyxy_px and grain_pixels', () => {
    const mask = decodeCocoRle(golden.grain_mask_rle)
    expect(mask.height).toBe(64)
    expect(mask.width).toBe(64)
    expect(mask.data).toBeInstanceOf(Uint8Array)
    expect(mask.data).toHaveLength(64 * 64)

    const coords = activePixels(mask)
    expect(coords).toHaveLength(golden.grain_pixels!)

    const [x1, y1, x2, y2] = golden.bbox_xyxy_px
    const expected: [number, number][] = []
    for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) expected.push([x, y])
    expect(coords).toEqual(expected)
  })

  it('decodes the backend golden clipped_chalk_rle as a subset of grain_mask_rle matching r_chalk', () => {
    const grain = decodeCocoRle(golden.grain_mask_rle)
    const chalk = decodeCocoRle(golden.clipped_chalk_rle!)
    expect(chalk.height).toBe(64)
    expect(chalk.width).toBe(64)

    let grainCount = 0
    let chalkCount = 0
    for (let i = 0; i < grain.data.length; i++) {
      if (grain.data[i] === 1) grainCount++
      if (chalk.data[i] === 1) {
        chalkCount++
        expect(grain.data[i]).toBe(1)
      }
    }
    expect(chalkCount).toBe(golden.chalky_pixels)
    expect(chalkCount / grainCount).toBe(golden.r_chalk)
  })

  it('transposes column-major RLE into row-major output on non-square masks with negative deltas', () => {
    // 3x5 (height=3, width=5) mask with 1s at (x=0,y=0), (x=0,y=2), (x=3,y=1), (x=4,y=2).
    // Column-major runs: [0, 1, 1, 1, 7, 1, 3, 1] -> COCO compressed "011060L0" (delta -4 -> 'L').
    const mask = decodeCocoRle({ size: [3, 5], counts: '011060L0' })
    expect(mask.height).toBe(3)
    expect(mask.width).toBe(5)
    expect(Array.from(mask.data)).toEqual([
      1,
      0,
      0,
      0,
      0, // y=0
      0,
      0,
      0,
      1,
      0, // y=1
      1,
      0,
      0,
      0,
      1, // y=2
    ])
  })

  it('handles multi-byte positive sign-extension and negative delta runs', () => {
    // 1x40 mask with runs [0, 1, 20, 1, 1, 1, 16]:
    // 20 needs 2 bytes ("d0") because bit 4 is set; delta -19 needs 2 bytes ("]O").
    const mask = decodeCocoRle({ size: [1, 40], counts: '01d00]O0?' })
    expect(activePixels(mask)).toEqual([
      [0, 0],
      [21, 0],
      [23, 0],
    ])
  })

  it('handles all-zero and all-one masks', () => {
    const empty = decodeCocoRle({ size: [4, 5], counts: 'd0' })
    expect(empty.data.every((v) => v === 0)).toBe(true)

    const full = decodeCocoRle({ size: [4, 5], counts: '0d0' })
    expect(full.data.every((v) => v === 1)).toBe(true)
  })

  it('rejects invalid dimensions, bad characters, truncated sequences, negative runs, and wrong pixel totals', () => {
    expect(() => decodeCocoRle({ size: [0, 4], counts: '' })).toThrow()
    expect(() => decodeCocoRle({ size: [4, -1], counts: '' })).toThrow()
    expect(() => decodeCocoRle({ size: [1.5, 4], counts: '' })).toThrow()
    expect(() => decodeCocoRle({ size: [10_000, 10_000], counts: '0' })).toThrow()
    expect(() => decodeCocoRle({ size: [2, 2], counts: '4 ' })).toThrow()
    expect(() => decodeCocoRle({ size: [2, 2], counts: 'p' })).toThrow()
    expect(() => decodeCocoRle({ size: [2, 2], counts: 'd' })).toThrow()
    expect(() => decodeCocoRle({ size: [2, 2], counts: '3' })).toThrow()
    expect(() => decodeCocoRle({ size: [2, 2], counts: '5' })).toThrow()
    expect(() => decodeCocoRle({ size: [2, 2], counts: '011L' })).toThrow()
    // Overlong varint (> 6 continuation bytes)
    expect(() => decodeCocoRle({ size: [2, 2], counts: 'dddddddd0' })).toThrow()
  })
})

describe('cropMask', () => {
  it('matches the full decoded golden grain and chalk masks inside the bounding box', () => {
    const fullGrain = decodeCocoRle(golden.grain_mask_rle)
    const fullChalk = decodeCocoRle(golden.clipped_chalk_rle!)
    const [x1, y1, x2, y2] = golden.bbox_xyxy_px
    const box = { x1, y1, x2, y2 }

    const croppedGrain = cropMask(golden.grain_mask_rle, box, 1)
    expect(croppedGrain).toMatchObject({ x0: x1 - 1, y0: y1 - 1, w: x2 - x1 + 2, h: y2 - y1 + 2 })
    expect(croppedGrain.data).toHaveLength(croppedGrain.w * croppedGrain.h)

    for (let y = croppedGrain.y0; y < croppedGrain.y0 + croppedGrain.h; y++) {
      for (let x = croppedGrain.x0; x < croppedGrain.x0 + croppedGrain.w; x++) {
        expect(croppedGrain.data[(y - croppedGrain.y0) * croppedGrain.w + (x - croppedGrain.x0)]).toBe(fullGrain.data[y * fullGrain.width + x])
      }
    }

    const croppedChalk = cropMask(golden.clipped_chalk_rle!, box)
    expect(croppedChalk).toMatchObject({ x0: x1, y0: y1, w: x2 - x1, h: y2 - y1 })
    let chalkPixels = 0
    for (let y = croppedChalk.y0; y < croppedChalk.y0 + croppedChalk.h; y++) {
      for (let x = croppedChalk.x0; x < croppedChalk.x0 + croppedChalk.w; x++) {
        const v = croppedChalk.data[(y - croppedChalk.y0) * croppedChalk.w + (x - croppedChalk.x0)]!
        expect(v).toBe(fullChalk.data[y * fullChalk.width + x])
        chalkPixels += v
      }
    }
    expect(chalkPixels).toBe(golden.chalky_pixels)
  })

  it('clamps crop coordinates to image bounds when margin extends past edges', () => {
    const crop = cropMask({ size: [3, 5], counts: '011060L0' }, { x1: 0, y1: 0, x2: 5, y2: 3 }, 4)
    expect(crop).toMatchObject({ x0: 0, y0: 0, w: 5, h: 3 })
    expect(Array.from(crop.data)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1])
  })
})
