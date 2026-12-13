import { useEffect, useMemo, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { getEvaluatorAsset, evaluationErrorMessage, type BlindedKernel } from '@/api/evaluation'
import { Skeleton } from '@/components/ui/primitives'
import { cropMask, type CroppedMask } from '@/lib/rle'
import { cn } from '@/lib/utils'

export interface EvaluatorImageState {
  url: string | null
  loading: boolean
  error: unknown
}

/** Downloads an authenticated evaluator image asset via `getEvaluatorAsset`, revoking its object URL on cleanup. */
export function useEvaluatorImageUrl(assetUrl: string | null | undefined): EvaluatorImageState {
  const [state, setState] = useState<EvaluatorImageState>(() => ({ url: null, loading: Boolean(assetUrl), error: null }))

  useEffect(() => {
    if (!assetUrl) {
      setState({ url: null, loading: false, error: null })
      return
    }
    const ac = new AbortController()
    let objectUrl: string | null = null
    setState({ url: null, loading: true, error: null })

    getEvaluatorAsset(assetUrl, ac.signal)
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
  }, [assetUrl])

  return state
}

const outlineStroke = (width: number, height: number) => Math.max(1, Math.round(Math.min(width, height) / 420))

function cropAt(crop: CroppedMask, x: number, y: number): number {
  const lx = x - crop.x0
  const ly = y - crop.y0
  if (lx < 0 || lx >= crop.w || ly < 0 || ly >= crop.h) return 0
  return crop.data[ly * crop.w + lx]!
}

function isOutlinePixel(crop: CroppedMask, x: number, y: number, step: number): boolean {
  return cropAt(crop, x - step, y) === 0 || cropAt(crop, x + step, y) === 0 || cropAt(crop, x, y - step) === 0 || cropAt(crop, x, y + step) === 0
}

function decodeKernelMasks(kernels: BlindedKernel[], width: number, height: number, stroke: number): Map<string, CroppedMask> {
  const out = new Map<string, CroppedMask>()
  if (width <= 0 || height <= 0) return out
  for (const k of kernels) {
    const rle = k.grain_mask_rle
    if (!rle || rle.size[0] !== height || rle.size[1] !== width) continue
    const [x1, y1, x2, y2] = k.bbox
    try {
      out.set(k.id, cropMask(rle, { x1, y1, x2, y2 }, stroke + 1))
    } catch {
      // Skip malformed masks rather than crashing the blinded viewer.
    }
  }
  return out
}

function paintBlindedOverlay(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  stroke: number,
  kernels: BlindedKernel[],
  decoded: Map<string, CroppedMask>,
  selectedId: string | null,
  doneIds: ReadonlySet<string>,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  if (!kernels.length || width <= 0 || height <= 0) return

  const img = ctx.createImageData(width, height)
  const buf = img.data

  // Blinded visual states reflect only this evaluator's local progress (never AI labels).
  for (const k of kernels) {
    const crop = decoded.get(k.id)
    if (!crop) continue
    const isSel = k.id === selectedId
    const isDone = doneIds.has(k.id)
    const [sr, sg, sb] = isSel ? [255, 255, 255] : isDone ? [34, 197, 94] : [245, 158, 11]
    const [fr, fg, fb, fa] = isSel ? [245, 196, 66, 72] : isDone ? [34, 197, 94, 38] : [245, 158, 11, 22]
    const edgeStep = isSel ? stroke + 1 : stroke

    const xEnd = crop.x0 + crop.w
    const yEnd = crop.y0 + crop.h
    for (let y = crop.y0; y < yEnd; y++) {
      const imgRow = y * width
      const cropRow = (y - crop.y0) * crop.w
      for (let x = crop.x0; x < xEnd; x++) {
        if (crop.data[cropRow + (x - crop.x0)] !== 1) continue
        const p = (imgRow + x) * 4
        const onEdge = isOutlinePixel(crop, x, y, 1) || (edgeStep > 1 && isOutlinePixel(crop, x, y, edgeStep))
        if (onEdge) {
          buf[p] = sr
          buf[p + 1] = sg
          buf[p + 2] = sb
          buf[p + 3] = 245
        } else {
          buf[p] = fr
          buf[p + 1] = fg
          buf[p + 2] = fb
          buf[p + 3] = fa
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0)

  // Draw numbered badges for every reference kernel (draw selected last so it stays on top).
  const fontSize = Math.max(11, Math.round(Math.min(width, height) / 34))
  const padX = Math.max(5, Math.round(fontSize * 0.45))
  const pillH = Math.round(fontSize * 1.45)
  const radius = Math.round(pillH / 2)
  ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const ordered = [...kernels].sort((a, b) => (a.id === selectedId ? 1 : b.id === selectedId ? -1 : a.index - b.index))
  for (const k of ordered) {
    const [x1, y1, x2] = k.bbox
    const isSel = k.id === selectedId
    const isDone = doneIds.has(k.id)
    const label = isDone ? `✓ ${k.index}` : `${k.index}`
    const pillW = Math.max(pillH, Math.ceil(ctx.measureText(label).width) + padX * 2)

    const cx = Math.max(pillW / 2 + 2, Math.min(width - pillW / 2 - 2, (x1 + x2) / 2))
    const preferTop = y1 - pillH / 2 - 4
    const cy = preferTop >= pillH / 2 + 2 ? preferTop : Math.min(height - pillH / 2 - 2, y1 + pillH / 2 + 2)

    const px = cx - pillW / 2
    const py = cy - pillH / 2

    ctx.beginPath()
    ctx.roundRect(px, py, pillW, pillH, radius)
    ctx.fillStyle = isSel ? '#ffffff' : isDone ? '#15803d' : 'rgba(18, 28, 21, 0.88)'
    ctx.fill()
    ctx.lineWidth = Math.max(1, stroke)
    ctx.strokeStyle = isSel ? '#f59e0b' : isDone ? '#86efac' : '#f59e0b'
    ctx.stroke()

    ctx.fillStyle = isSel ? '#142018' : '#ffffff'
    ctx.fillText(label, cx, cy + 0.5)
  }
}

/**
 * Blinded evaluator image viewer: renders authenticated RGB (with COCO RLE kernel outlines and numbers)
 * or raw 850 nm NIR capture when available. Never renders AI predictions, scores, or model labels.
 */
export function BlindedImageViewer({
  rgb,
  nirAssetUrl,
  mode,
  kernels,
  selectedId,
  doneIds,
  onSelect,
}: {
  rgb: EvaluatorImageState
  nirAssetUrl: string | null
  mode: 'rgb' | 'nir'
  kernels: BlindedKernel[]
  selectedId: string | null
  doneIds: ReadonlySet<string>
  onSelect: (kernelId: string) => void
}) {
  const nir = useEvaluatorImageUrl(mode === 'nir' ? nirAssetUrl : null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null)

  const maskSize = useMemo(() => {
    const first = kernels.find((k) => k.grain_mask_rle?.size?.length === 2)
    return first ? { height: first.grain_mask_rle.size[0], width: first.grain_mask_rle.size[1] } : null
  }, [kernels])

  const imageSize = maskSize ?? naturalSize
  const width = imageSize?.width ?? 0
  const height = imageSize?.height ?? 0
  const stroke = width > 0 && height > 0 ? outlineStroke(width, height) : 1

  const decoded = useMemo(() => decodeKernelMasks(kernels, width, height, stroke), [height, kernels, stroke, width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || mode === 'nir' || width <= 0 || height <= 0) return
    paintBlindedOverlay(canvas, width, height, stroke, kernels, decoded, selectedId, doneIds)
  }, [decoded, doneIds, height, kernels, mode, selectedId, stroke, width])

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode === 'nir' || width <= 0 || height <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ix = Math.floor(((e.clientX - rect.left) / rect.width) * width)
    const iy = Math.floor(((e.clientY - rect.top) / rect.height) * height)
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return

    for (const k of kernels) {
      const crop = decoded.get(k.id)
      if (crop && cropAt(crop, ix, iy) === 1) {
        onSelect(k.id)
        return
      }
    }
    const hit = kernels.find((k) => {
      const [x1, y1, x2, y2] = k.bbox
      return ix >= x1 && ix <= x2 && iy >= y1 && iy <= y2
    })
    if (hit) onSelect(hit.id)
  }

  if (mode === 'nir') {
    return (
      <div className="flex h-full w-full flex-col bg-forest">
        <div className="relative flex min-h-0 flex-1 items-center justify-center p-2">
          {!nirAssetUrl ? (
            <p className="px-4 text-center text-xs text-forest-fg/75">No NIR image is available for this task.</p>
          ) : nir.loading ? (
            <Skeleton className="h-full w-full" />
          ) : nir.error || !nir.url ? (
            <p className="px-4 text-center text-xs text-forest-fg/80">{evaluationErrorMessage(nir.error)}</p>
          ) : (
            <img src={nir.url} alt="Raw 850 nm NIR capture" className="block max-h-full max-w-full object-contain" />
          )}
        </div>
        <div className="flex items-start gap-2 border-t border-white/10 bg-black/35 px-3 py-2 text-[11px] leading-snug text-forest-fg/85">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>Raw, unregistered NIR capture. Reference kernel outlines and numbers are in RGB coordinates and appear on the RGB view.</span>
        </div>
      </div>
    )
  }

  if (rgb.loading) return <Skeleton className="h-full w-full" />
  if (rgb.error || !rgb.url) {
    return <div className="flex h-full w-full items-center justify-center bg-forest p-4 text-center text-xs text-forest-fg/80">{evaluationErrorMessage(rgb.error)}</div>
  }

  const landscape = width >= height

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-forest">
      <div
        className={cn('relative max-h-full max-w-full', width > 0 ? (landscape ? 'w-full' : 'h-full') : 'w-full')}
        style={width > 0 && height > 0 ? { aspectRatio: `${width} / ${height}` } : undefined}
      >
        <img
          src={rgb.url}
          alt="Blinded RGB capture for evaluation"
          className="block h-full w-full select-none object-contain"
          onLoad={(e) => {
            const el = e.currentTarget
            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
              setNaturalSize({ width: el.naturalWidth, height: el.naturalHeight })
            }
          }}
        />
        {width > 0 && height > 0 && (
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            onClick={handleClick}
            className="absolute inset-0 h-full w-full cursor-pointer"
            aria-label="Reference kernel outlines"
          />
        )}
      </div>
    </div>
  )
}

/** Zoomed crop of one reference kernel from the already-loaded RGB image. */
export function BlindedKernelCrop({ kernel, rgbUrl }: { kernel: BlindedKernel; rgbUrl: string | null }) {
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
      const [h, w] = kernel.grain_mask_rle.size
      const imgW = w > 0 ? w : img.naturalWidth
      const imgH = h > 0 ? h : img.naturalHeight
      const [x1, y1, x2, y2] = kernel.bbox
      const bw = Math.max(1, x2 - x1)
      const bh = Math.max(1, y2 - y1)
      const pad = Math.max(bw, bh) * 0.35
      const sx = Math.max(0, x1 - pad)
      const sy = Math.max(0, y1 - pad)
      const sw = Math.min(imgW - sx, bw + pad * 2)
      const sh = Math.min(imgH - sy, bh + pad * 2)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#18211b'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      if (sw > 0 && sh > 0) {
        const scale = Math.min(canvas.width / sw, canvas.height / sh)
        const dw = sw * scale
        const dh = sh * scale
        const dx = (canvas.width - dw) / 2
        const dy = (canvas.height - dh) / 2
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
      }
    }
    img.src = rgbUrl
    return () => {
      cancelled = true
    }
  }, [kernel, rgbUrl])

  if (!rgbUrl) return <div className="h-28 w-full rounded-lg bg-forest" />
  return (
    <canvas ref={canvasRef} width={320} height={140} className="block h-28 w-full rounded-lg border border-border bg-forest" aria-label={`Zoomed view of kernel ${kernel.index}`} />
  )
}
