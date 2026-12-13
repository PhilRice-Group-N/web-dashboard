import { useEffect, useMemo, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { getRunAsset } from '@/api/runs'
import type { Kernel, ScanLiveData } from '@/api/types'
import type { ImageMode } from '@/components/GrainImage'
import { LABEL_COLOR } from '@/components/grade'
import { Skeleton } from '@/components/ui/primitives'
import { CHALKY_THRESHOLD, isBorderline, kernelLabel, rChalkColor } from '@/lib/chalkiness'
import { describeError } from '@/lib/errors'
import { decodeCocoRle, type DecodedMask } from '@/lib/rle'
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

type DecodedEntry = { grain: DecodedMask; chalk: DecodedMask | null }

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = Number.parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function decodeMasks(masks: ScanLiveData['masks']): Map<number, DecodedEntry> {
  const out = new Map<number, DecodedEntry>()
  for (const [key, entry] of Object.entries(masks)) {
    try {
      const grain = decodeCocoRle(entry.grain)
      const chalk = entry.chalk ? decodeCocoRle(entry.chalk) : null
      out.set(Number(key), { grain, chalk })
    } catch {
      // Skip malformed masks rather than crashing the whole view.
    }
  }
  return out
}

function isOutlinePixel(data: Uint8Array, width: number, height: number, x: number, y: number, step: number): boolean {
  if (x - step < 0 || x + step >= width || y - step < 0 || y + step >= height) return true
  return data[y * width + (x - step)] === 0 || data[y * width + (x + step)] === 0 || data[(y - step) * width + x] === 0 || data[(y + step) * width + x] === 0
}

function paintOverlay(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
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
  const stroke = Math.max(1, Math.round(Math.min(width, height) / 450))

  for (const k of kernels) {
    const isSel = selected === k.kernel
    if (mode === 'rgb' && !isSel) continue

    const entry = decoded.get(k.kernel)
    if (!entry) continue
    const { grain, chalk } = entry
    if (grain.width !== width || grain.height !== height) continue

    const label = kernelLabel(k, wholeLength, threshold)
    const hex = mode === 'chalky' ? rChalkColor(k.r_chalk) : LABEL_COLOR[label]
    const [r, g, b] = parseHex(hex)
    const [sr, sg, sb] = isSel ? [255, 255, 255] : [r, g, b]
    const dashed = mode === 'chalky' && isBorderline(k.r_chalk) && !isSel

    const x1 = Math.max(0, Math.floor(k.x * width) - stroke)
    const y1 = Math.max(0, Math.floor(k.y * height) - stroke)
    const x2 = Math.min(width, Math.ceil((k.x + k.w) * width) + stroke)
    const y2 = Math.min(height, Math.ceil((k.y + k.h) * height) + stroke)
    const grainData = grain.data
    const chalkData = chalk && chalk.width === width && chalk.height === height ? chalk.data : null

    for (let y = y1; y < y2; y++) {
      const row = y * width
      for (let x = x1; x < x2; x++) {
        const i = row + x
        if (grainData[i] !== 1) continue
        const p = i * 4
        const onEdge = isOutlinePixel(grainData, width, height, x, y, 1) || (stroke > 1 && isOutlinePixel(grainData, width, height, x, y, stroke))

        if (onEdge) {
          if (dashed && ((x + y) >> 2) % 2 === 1) continue
          buf[p] = sr
          buf[p + 1] = sg
          buf[p + 2] = sb
          buf[p + 3] = 240
        } else if (mode === 'chalky' && chalkData?.[i] === 1) {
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
  const nir = useAuthImageUrl(mode === 'nir' ? live.assets.nir : undefined)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const decoded = useMemo(() => decodeMasks(live.masks), [live.masks])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || mode === 'nir') return
    paintOverlay(canvas, width, height, kernels, decoded, mode, threshold, wholeLength, selected)
  }, [decoded, height, kernels, mode, selected, threshold, wholeLength, width])

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelect || mode === 'nir') return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ix = Math.floor(((e.clientX - rect.left) / rect.width) * width)
    const iy = Math.floor(((e.clientY - rect.top) / rect.height) * height)
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return

    for (const k of kernels) {
      const grain = decoded.get(k.kernel)?.grain
      if (grain && grain.width === width && grain.height === height && grain.data[iy * width + ix] === 1) {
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
