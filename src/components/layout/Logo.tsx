import { Link } from '@tanstack/react-router'
import { BRAND } from '@/lib/brand'
import { useUi } from '@/store'
import { cn } from '@/lib/utils'

/**
 * GrainVision mark — the official SVGs in /public (favicon-light.svg / favicon-dark.svg),
 * also used as the browser-tab icon. Variant follows the active palette: light theme → light mark, dark → dark.
 */
export function LogoMark({ className, variant }: { className?: string; variant?: 'light' | 'dark' }) {
  const theme = useUi((s) => s.theme)
  return <img src={`/favicon-${variant ?? theme}.svg`} alt={`${BRAND.name} logo`} width={32} height={32} draggable={false} className={cn('size-8 shrink-0', className)} />
}

export function Logo({ sub, to = '/', className, tone = 'light' }: { sub?: boolean; to?: string; className?: string; tone?: 'light' | 'dark' }) {
  return (
    <Link to={to} className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className={cn('block text-xs font-semibold', tone === 'light' ? 'text-forest-fg' : 'text-fg')}>{BRAND.name}</span>
        {sub && <span className={cn('block text-[11px]', tone === 'light' ? 'text-forest-fg/70' : 'text-fg-muted')}>{BRAND.tagline}</span>}
      </span>
    </Link>
  )
}
