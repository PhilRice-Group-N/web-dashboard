/**
 * Adapter from the api-server's 48-field `gv-kernel-v1.0` record (`KernelRecord`) to the dashboard's
 * view-layer `Kernel` shape.
 */
import type { GrainClass, KernelRecord } from '@/api/runs'
import type { Kernel, KernelClass } from '@/api/types'

const CLASS_MAP: Record<GrainClass, KernelClass> = {
  milled_grain: 'rice',
  discolored: 'discolored',
  red: 'red',
  paddy_admixture: 'paddy',
  foreign_matter: 'foreign',
}

/** Maps a backend `gv-kernel-v1.0` `grain_class` to the dashboard's `KernelClass`. */
export function mapGrainClass(grainClass: GrainClass): KernelClass {
  return CLASS_MAP[grainClass]
}

export interface PairDimensions {
  width_px: number
  height_px: number
  /** 0-based image pair index within a multi-pair scan (defaults to `0`). */
  pair?: number
}

/**
 * Converts one canonical `KernelRecord` into the dashboard's `Kernel` model.
 *
 * Normalizes the half-open pixel bounding box `[x1, y1, x2, y2)` into `[0, 1]` using the image pair's
 * `width_px` and `height_px`. Preserves `r_chalk: null` on invalid or excluded kernels (never coerces
 * missing chalkiness to `0`). Uncalibrated `null` dimensions fall back to `0` until Phase 2 updates
 * ScanDetailPage to render nullable `length_mm`/`width_mm`.
 */
export function toAppKernel(record: KernelRecord, dims: PairDimensions): Kernel {
  const { width_px, height_px, pair = 0 } = dims
  if (!Number.isFinite(width_px) || !Number.isFinite(height_px) || width_px <= 0 || height_px <= 0) {
    throw new RangeError(`Pair dimensions (${width_px}x${height_px}) must be positive finite numbers.`)
  }
  const [x1, y1, x2, y2] = record.bbox_xyxy_px
  return {
    kernel: record.kernel_index,
    pair,
    cls: mapGrainClass(record.grain_class),
    confidence: record.confidence_grain ?? 0,
    r_chalk: record.measurement_validity === 'valid' ? record.r_chalk : null,
    length_mm: record.length_mm ?? 0,
    width_mm: record.width_mm ?? 0,
    x: x1 / width_px,
    y: y1 / height_px,
    w: (x2 - x1) / width_px,
    h: (y2 - y1) / height_px,
    angle: 0,
  }
}
