/**
 * Lossless COCO compressed binary RLE mask decoder (column-major LEB128/delta-2).
 *
 * Matches the backend `gv-kernel-v1.0` `grain_mask_rle` and `clipped_chalk_rle` format (`size: [height, width]`,
 * string `counts`), returning a row-major `Uint8Array` (`data[y * width + x]` is `0` or `1`) ready for canvas rendering.
 */
import type { CocoRle } from '@/api/runs'

export type { CocoRle }

/** Upper bound on decoded mask area (matches the backend guard). */
export const MAX_RLE_PIXELS = 25_000_000

/** Six 5-bit LEB128 chunks hold signed values up to +/-2^29 (~536M), well above MAX_RLE_PIXELS. */
const MAX_VARINT_CHUNKS = 6

export interface DecodedMask {
  height: number
  width: number
  /** Row-major binary mask (`data[y * width + x]` is `0` or `1`). */
  data: Uint8Array
}

/** Decode a COCO compressed binary RLE object into a row-major 2D mask (`0`/`1` bytes). */
export function decodeCocoRle(rle: CocoRle, maxPixels = MAX_RLE_PIXELS): DecodedMask {
  const { size, counts } = rle
  if (!Array.isArray(size) || size.length !== 2) {
    throw new RangeError("RLE 'size' must be a 2-element [height, width] tuple.")
  }
  const [height, width] = size
  if (!Number.isInteger(height) || !Number.isInteger(width) || height <= 0 || width <= 0) {
    throw new RangeError(`RLE dimensions (${height}, ${width}) must be positive integers.`)
  }
  const area = height * width
  if (area > maxPixels) {
    throw new RangeError(`RLE area ${area} exceeds limit ${maxPixels}.`)
  }
  if (typeof counts !== 'string') {
    throw new TypeError("RLE 'counts' must be a compressed string.")
  }

  const cnts: number[] = []
  let total = 0
  let p = 0
  const n = counts.length

  while (p < n) {
    let x = 0
    let k = 0
    let more = true
    while (more) {
      if (p >= n) throw new Error('Truncated COCO RLE counts string.')
      if (k >= MAX_VARINT_CHUNKS) throw new RangeError('COCO RLE run length exceeds supported bit width.')
      const c = counts.charCodeAt(p) - 48
      if (c < 0 || c > 63) throw new Error(`Invalid character in COCO RLE counts string at index ${p}.`)
      x += (c & 0x1f) * 2 ** (5 * k)
      more = Boolean(c & 0x20)
      p++
      k++
      if (!more && c & 0x10) x -= 2 ** (5 * k)
    }
    if (cnts.length > 2) x += cnts[cnts.length - 2]!
    if (x < 0) throw new Error('Decoded negative run length in COCO RLE.')
    cnts.push(x)
    total += x
  }

  if (total !== area) {
    throw new Error(`Decoded RLE run sum ${total} does not equal mask area ${area}.`)
  }

  const data = new Uint8Array(area)
  let idx = 0
  let val = 0
  for (const run of cnts) {
    if (val === 1 && run > 0) {
      let col = Math.floor(idx / height)
      let row = idx - col * height
      for (let j = 0; j < run; j++) {
        data[row * width + col] = 1
        if (++row === height) {
          row = 0
          col++
        }
      }
    }
    idx += run
    val ^= 1
  }

  return { height, width, data }
}
