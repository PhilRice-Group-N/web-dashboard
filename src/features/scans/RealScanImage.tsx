import { useEffect, useMemo, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { getRunAsset } from '@/api/runs'
import type { Kernel, ScanLiveData } from '@/api/types'
import type { ImageMode } from '@/components/GrainImage'
import { LABEL_COLOR } from '@/components/grade'
import { Skeleton } from '@/components/ui/primitives'
import { CHALKY_THRESHOLD, isBorderline, kernelLabel, rChalkColor } from '@/lib/chalkiness'
import { describeError } from '@/lib/errors'
import { cropMask, type CroppedMask } from '@/lib/rle'
import { cn } from '@/lib/utils'

interface AuthImageState {
  url: string | null
  loading: boolean
  error: unknown
}

/** Downloads an authenticated run image via `requestBlob()`, exposing a managed object URL revoked on cleanup. */
export function useAuthImageUrl(assetPath: string | undefined): AuthImageState {
  const [state, setState] = useState<AuthImageState>(() => ({ url: null, loading: Boolean(assetPath), error: null }))

  useEffect(() => {
    if (!assetPath) {
      setState({ url: null, loading: false, error: null })
      return
    }
    const ac = new AbortController()
    let objectUrl: string | null = null
    setState({ url: null, loading: true, error: null })

    getRunAsset(assetPath, ac.signal)
      .then((blob) => {
        if (ac.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setState({ url: objectUrl, loading: false, error: null })
      })
      .catch((error) => {
        if (ac.signal.aborted) return
        setState({ url: null, loading: false, error })
      })

    return () => {
      ac.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [assetPath])

  return state
}

type DecodedEntry = { grain: CroppedMask; chalk: CroppedMask | null }

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = Number.parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const outlineStroke = (width: number, height: number) => Math.max(1, Math.round(Math.min(width, height) / 450))

/** Decodes each kernel's RLE straight into its clamped bounding-box crop so memory stays bounded on large images. */
function decodeMasks(masks: ScanLiveData['masks'], kernels: Kernel[], width: number, height: number, stroke: number): Map<number, DecodedEntry> {
  const out = new Map<number, DecodedEntry>()
  for (const k of kernels) {
    const entry = masks[k.kernel]
    if (!entry) continue
    if (entry.grain.size[0] !== height || entry.grain.size[1] !== width) continue
    const box = {
      x1: Math.floor(k.x * width),
      y1: Math.floor(k.y * height),
      x2: Math.ceil((k.x + k.w) * width),
      y2: Math.ceil((k.y + k.h) * height),
    }
    try {
      const grain = cropMask(entry.grain, box, stroke)
      const chalk = entry.chalk && entry.chalk.size[0] === height && entry.chalk.size[1] === width ? cropMask(entry.chalk, box, 0) : null
      out.set(k.kernel, { grain, chalk })
    } catch {
      // Skip malformed masks rather than crashing the whole view.
    }
  }
  return out
}

function cropAt(crop: CroppedMask, x: number, y: number): number {
  const lx = x - crop.x0
  const ly = y - crop.y0
  if (lx < 0 || lx >= crop.w || ly < 0 || ly >= crop.h) return 0
  return crop.data[ly * crop.w + lx]!
}

function isOutlinePixel(crop: CroppedMask, x: number, y: number, step: number): boolean {
  return cropAt(crop, x - step, y) === 0 || cropAt(crop, x + step, y) === 0 || cropAt(crop, x, y - step) === 0 || cropAt(crop, x, y + step) === 0
}

function paintOverlay(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  stroke: number,
  kernels: Kernel[],
  decoded: Map<number, DecodedEntry>,
  mode: ImageMode,
  threshold: number,
  wholeLength: number,
  selected: number | null,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  if (mode === 'nir') return
  if (mode === 'rgb' && selected == null) return

  const img = ctx.createImageData(width, height)
  const buf = img.data

  for (const k of kernels) {
    const isSel = selected === k.kernel
    if (mode === 'rgb' && !isSel) continue

    const entry = decoded.get(k.kernel)
    if (!entry) continue
    const { grain, chalk } = entry

    const label = kernelLabel(k, wholeLength, threshold)
    const hex = mode === 'chalky' ? rChalkColor(k.r_chalk) : LABEL_COLOR[label]
    const [r, g, b] = parseHex(hex)
    const [sr, sg, sb] = isSel ? [255, 255, 255] : [r, g, b]
    const dashed = mode === 'chalky' && isBorderline(k.r_chalk) && !isSel

    const xEnd = grain.x0 + grain.w
    const yEnd = grain.y0 + grain.h

    for (let y = grain.y0; y < yEnd; y++) {
      const imgRow = y * width
      const cropRow = (y - grain.y0) * grain.w
      for (let x = grain.x0; x < xEnd; x++) {
        if (grain.data[cropRow + (x - grain.x0)] !== 1) continue
        const p = (imgRow + x) * 4
        const onEdge = isOutlinePixel(grain, x, y, 1) || (stroke > 1 && isOutlinePixel(grain, x, y, stroke))

        if (onEdge) {
          if (dashed && ((x + y) >> 2) % 2 === 1) continue
          buf[p] = sr
          buf[p + 1] = sg
          buf[p + 2] = sb
          buf[p + 3] = 240
        } else if (mode === 'chalky' && chalk && cropAt(chalk, x, y) === 1) {
          buf[p] = r
          buf[p + 1] = g
          buf[p + 2] = b
          buf[p + 3] = 210
        } else {
          buf[p] = r
          buf[p + 1] = g
          buf[p + 2] = b
          buf[p + 3] = isSel ? 90 : mode === 'outlines' ? 40 : 28
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0)
}

/**
 * Live-mode capture viewer: loads real RGB/NIR blobs via `requestBlob()` and draws decoded COCO RLE masks
 * (`grain_mask_rle` / `clipped_chalk_rle`) on a pixel-aligned canvas over the RGB frame.
 */
export function RealScanImage({
  live,
  kernels,
  rgb,
  mode = 'chalky',
  threshold = CHALKY_THRESHOLD,
  wholeLength,
  selected = null,
  onSelect,
}: {
  live: ScanLiveData
  kernels: Kernel[]
  rgb: AuthImageState
  mode?: ImageMode
  threshold?: number
  wholeLength: number
  selected?: number | null
  onSelect?: (kernel: number) => void
}) {
  const { width, height } = live.imageSize
  const stroke = outlineStroke(width, height)
  const nir = useAuthImageUrl(mode === 'nir' ? live.assets.nir : undefined)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const decoded = useMemo(() => decodeMasks(live.masks, kernels, width, height, stroke), [height, kernels, live.masks, stroke, width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || mode === 'nir') return
    paintOverlay(canvas, width, height, stroke, kernels, decoded, mode, threshold, wholeLength, selected)
  }, [decoded, height, kernels, mode, selected, stroke, threshold, wholeLength, width])

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelect || mode === 'nir') return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ix = Math.floor(((e.clientX - rect.left) / rect.width) * width)
    const iy = Math.floor(((e.clientY - rect.top) / rect.height) * height)
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return

    for (const k of kernels) {
      const grain = decoded.get(k.kernel)?.grain
      if (grain && cropAt(grain, ix, iy) === 1) {
        onSelect(k.kernel)
        return
      }
    }
    const nx = ix / width
    const ny = iy / height
    const hit = kernels.find((k) => nx >= k.x && nx <= k.x + k.w && ny >= k.y && ny <= k.y + k.h)
    if (hit) onSelect(hit.kernel)
  }

  if (mode === 'nir') {
    return (
      <div className="flex h-full w-full flex-col bg-forest">
        <div className="relative flex min-h-0 flex-1 items-center justify-center p-2">
          {!live.assets.nir ? (
            <p className="px-4 text-center text-xs text-forest-fg/75">No NIR image was uploaded for this run.</p>
          ) : nir.loading ? (
            <Skeleton className="h-full w-full" />
          ) : nir.error || !nir.url ? (
            <p className="px-4 text-center text-xs text-forest-fg/80">{describeError(nir.error, 'the NIR image').body}</p>
          ) : (
            <img src={nir.url} alt="Raw unregistered 850 nm NIR capture" className="block max-h-full max-w-full object-contain" />
          )}
        </div>
        <div className="flex items-start gap-2 border-t border-white/10 bg-black/35 px-3 py-2 text-[11px] leading-snug text-forest-fg/85">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>Raw, unregistered NIR image. Kernel outlines and chalky masks are in RGB coordinates and are drawn on the RGB views only.</span>
        </div>
      </div>
    )
  }

  if (rgb.loading) return <Skeleton className="h-full w-full" />
  if (rgb.error || !rgb.url) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-forest p-4 text-center text-xs text-forest-fg/80">{describeError(rgb.error, 'the RGB image').body}</div>
    )
  }

  const landscape = width >= height

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-forest">
      <div className={cn('relative max-h-full max-w-full', landscape ? 'w-full' : 'h-full')} style={{ aspectRatio: `${width} / ${height}` }}>
        <img src={rgb.url} alt="Visible RGB capture" className="block h-full w-full select-none" />
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          onClick={handleClick}
          className={cn('absolute inset-0 h-full w-full', onSelect && 'cursor-pointer')}
          aria-label="Kernel mask overlay"
        />
      </div>
    </div>
  )
}

/** Zoomed crop of a single live kernel from the already-loaded RGB image. */
export function RealKernelCrop({ kernel, rgbUrl, imageSize }: { kernel: Kernel; rgbUrl: string | null; imageSize: { width: number; height: number } }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !rgbUrl) return
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const { width, height } = imageSize
      const bw = Math.max(1, kernel.w * width)
      const bh = Math.max(1, kernel.h * height)
      const pad = Math.max(bw, bh) * 0.35
      const sx = Math.max(0, kernel.x * width - pad)
      const sy = Math.max(0, kernel.y * height - pad)
      const sw = Math.min(width - sx, bw + pad * 2)
      const sh = Math.min(height - sy, bh + pad * 2)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
    }
    img.src = rgbUrl
    return () => {
      cancelled = true
    }
  }, [imageSize, kernel.h, kernel.w, kernel.x, kernel.y, rgbUrl])

  if (!rgbUrl) return <div className="h-full w-full bg-forest" />
  return <canvas ref={canvasRef} width={160} height={80} className="block h-full w-full bg-forest object-cover" aria-hidden />
}
