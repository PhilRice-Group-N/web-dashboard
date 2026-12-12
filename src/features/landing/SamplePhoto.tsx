import { CHALKY_THRESHOLD, isBorderline, kernelLabel, rChalkColor } from '@/lib/chalkiness'
import { LABEL_COLOR } from '@/components/grade'
import { DEMO_WHOLE, SAMPLE_PHOTO, SAMPLE_SIZE, type SampleKernel, DEMO_KERNELS } from './sample'

/** A rotated outline around one kernel of the sample photo. */
export function Outline({ k, color, fill = 'none', dashed }: { k: SampleKernel; color: string; fill?: string; dashed?: boolean }) {
  return (
    <rect
      x={k.cx - k.len / 2 - 3}
      y={k.cy - k.wid / 2 - 3}
      width={k.len + 6}
      height={k.wid + 6}
      rx={Math.min(k.wid, k.len) / 2 + 3}
      transform={`rotate(${k.deg} ${k.cx} ${k.cy})`}
      fill={fill}
      stroke={color}
      strokeWidth={2}
      strokeDasharray={dashed ? '5 4' : undefined}
    />
  )
}

/** Top of a kernel's outline, where its label sits. */
export const labelY = (k: SampleKernel) => k.cy - (k.h * SAMPLE_SIZE) / 2 - 7

/**
 * The real capture, as is (`raw`), with class outlines, or with each rice kernel tinted by R_chalk.
 * Only odd-one-out kernels get a text label, so the photo stays readable.
 */
export function SamplePhoto({
  mode = 'raw',
  viewBox = `0 0 ${SAMPLE_SIZE} ${SAMPLE_SIZE}`,
  className = 'block size-full',
}: {
  mode?: 'raw' | 'outlines' | 'chalky'
  viewBox?: string
  className?: string
}) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" className={className} role="img" aria-label="Rice sample captured by the early prototype">
      <image href={SAMPLE_PHOTO} width={SAMPLE_SIZE} height={SAMPLE_SIZE} />
      {mode !== 'raw' &&
        DEMO_KERNELS.map((k) => {
          const label = kernelLabel(k, DEMO_WHOLE)
          const color = mode === 'chalky' ? rChalkColor(k.r_chalk) : LABEL_COLOR[label]
          const text =
            mode === 'chalky'
              ? k.r_chalk != null && k.r_chalk >= 0.3
                ? k.r_chalk.toFixed(2)
                : null
              : label === 'chalky'
                ? `R ${k.r_chalk!.toFixed(2)}`
                : label === 'clear'
                  ? null
                  : label
          return (
            <g key={k.kernel}>
              <Outline
                k={k}
                color={color}
                fill={mode === 'chalky' && k.r_chalk != null ? `${color}55` : 'none'}
                dashed={mode === 'chalky' && isBorderline(k.r_chalk) && k.r_chalk! < CHALKY_THRESHOLD}
              />
              {text && (
                <text x={k.cx} y={labelY(k)} textAnchor="middle" fill={color} fontSize="13" fontWeight="600" fontFamily="Inter, sans-serif">
                  {text}
                </text>
              )}
            </g>
          )
        })}
    </svg>
  )
}
