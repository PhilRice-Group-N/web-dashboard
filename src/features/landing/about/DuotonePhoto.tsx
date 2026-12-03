import { cn } from '@/lib/utils'

/**
 * Brand duotone: shadows → forest green, highlights → warm gold-cream. Turns full colour when `color` is true
 * (driven by the parent's hover/focus/selection). Unifies photos taken in different places and lighting.
 */
export function DuotonePhoto({ src, alt, focus = 'center', color = false, className }: { src: string; alt: string; focus?: string; color?: boolean; className?: string }) {
  const img = 'absolute inset-0 h-full w-full object-cover'
  return (
    <div className={cn('relative isolate overflow-hidden bg-[#ead9ae]', className)}>
      {/* highlights: gold-cream × grayscale photo */}
      <img src={src} alt="" aria-hidden loading="lazy" draggable={false} className={cn(img, 'mix-blend-multiply grayscale contrast-[1.15]')} style={{ objectPosition: focus }} />
      {/* shadows: lifted to forest */}
      <div className="absolute inset-0 bg-[#1e3326] mix-blend-lighten" aria-hidden />
      {/* full colour, revealed on hover/selection */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        draggable={false}
        className={cn(img, 'transition-opacity duration-500 ease-out', color ? 'opacity-100' : 'opacity-0')}
        style={{ objectPosition: focus }}
      />
    </div>
  )
}
