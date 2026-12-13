import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { DropdownMenu } from 'radix-ui'
import { BookOpen, ChevronRight, ChevronsUpDown, LogOut, PanelLeftClose, PanelLeftOpen, Settings, User as UserIcon, X } from 'lucide-react'
import { listDevices } from '@/api'
import { canAccess, homeFor, ROLE_LABEL, signOut, useCurrentUser } from '@/auth'
import { BRAND } from '@/lib/brand'
import { cn, initials } from '@/lib/utils'
import { LogoMark } from './Logo'
import { navFor } from './nav'

/** Text that fades/clips away as the sidebar narrows, instead of jumping. */
function Fade({ hidden, children, className }: { hidden: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'min-w-0 whitespace-nowrap transition-[opacity,transform] duration-200 ease-out',
        hidden ? 'pointer-events-none -translate-x-1 opacity-0' : 'opacity-100 delay-75',
        className,
      )}
      aria-hidden={hidden || undefined}
    >
      {children}
    </span>
  )
}

/**
 * Sidebar body. `variant="rail"` is the desktop sidebar that collapses to icons;
 * `variant="drawer"` is the phone/tablet slide-in menu (toggle button closes it).
 */
export function SidebarContent({ variant, collapsed = false, onToggle }: { variant: 'rail' | 'drawer'; collapsed?: boolean; onToggle: () => void }) {
  const user = useCurrentUser()
  const seesDevices = !!user && canAccess(user.role, '/devices')
  const isAdmin = !!user && canAccess(user.role, '/users')
  // Pending sign-ups badge for admins. The list itself caps at 100; the badge only needs "how many on page 1".
  const { data: pending } = useQuery({
    queryKey: ['pending-accounts', 'badge'],
    queryFn: () => import('@/api/users').then((m) => m.listPendingAccounts(null, 100)),
    enabled: isAdmin,
    refetchInterval: 60_000,
  })
  const pendingCount = pending ? pending.items.length : 0
  const pendingLabel = pending?.next_after ? `${pendingCount}+` : String(pendingCount)
  const { data: devices } = useQuery({ queryKey: ['devices'], queryFn: listDevices, enabled: seesDevices })
  const online = devices?.filter((d) => d.status === 'active').length ?? 0
  // Retired devices can no longer sign in, so they don't count towards the fleet.
  const fleet = devices?.filter((d) => d.status !== 'retired').length
  const c = variant === 'rail' && collapsed

  // Desktop rail: clicking anywhere on the sidebar's empty space toggles it (links, buttons and menus keep their own behaviour).
  // Note React events bubble through portals, so clicks inside the account menu must be excluded too.
  const onRailClick = (e: React.MouseEvent) => {
    if (variant !== 'rail') return
    if ((e.target as HTMLElement).closest('a, button, input, select, [role="menu"], [role="menuitem"], [data-radix-popper-content-wrapper]')) return
    onToggle()
  }

  return (
    <div
      onClick={onRailClick}
      className={cn('flex h-full flex-col overflow-hidden bg-forest text-forest-fg', variant === 'rail' && (c ? 'cursor-e-resize' : 'cursor-w-resize'))}
      title={variant === 'rail' ? (c ? 'Click to expand' : 'Click to collapse') : undefined}
    >
      {/* Header: logo + toggle button live inside the sidebar */}
      <div className={cn('flex items-center gap-2 pt-5 pb-6 transition-[padding] duration-300', c ? 'flex-col px-3' : 'px-4')}>
        <Link to={user ? homeFor(user.role) : '/results'} className="flex min-w-0 flex-1 items-center gap-2.5" aria-label={`${BRAND.name} home`}>
          <LogoMark />
          {!c && (
            <Fade hidden={c} className="leading-tight">
              <span className="block text-xs font-semibold">{BRAND.name}</span>
              <span className="block text-[11px] text-forest-fg/70">{BRAND.tagline}</span>
            </Fade>
          )}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-forest-fg/70 transition-colors hover:bg-white/10 hover:text-forest-fg"
          aria-label={variant === 'drawer' ? 'Close menu' : c ? 'Expand sidebar' : 'Collapse sidebar'}
          title={variant === 'drawer' ? 'Close menu' : c ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {variant === 'drawer' ? <X className="size-4" /> : c ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
      </div>

      {(['platform', 'admin'] as const).map((section) => {
        const items = navFor(user?.role).filter((n) => (n.section ?? 'platform') === section)
        if (!items.length) return null
        return (
          <div key={section} className={cn(section === 'admin' && 'mt-5')}>
            <div className={cn('h-4 px-4 pb-2 text-[10px] font-semibold tracking-[0.12em] text-forest-fg/60 uppercase transition-opacity duration-200', c && 'opacity-0')}>
              {section === 'admin' ? 'Admin' : 'Platform'}
            </div>
            <nav className="flex flex-col gap-1 px-3">
              {items.map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  onClick={variant === 'drawer' ? onToggle : undefined}
                  title={c ? n.label : undefined}
                  className="flex h-9 items-center gap-3 rounded-md border-l-2 border-transparent px-[11px] text-[13px] text-forest-fg/85 transition-colors hover:bg-white/5 hover:text-forest-fg"
                  activeProps={{ className: '!border-gold bg-primary/80 !text-white font-medium' }}
                >
                  <span className="relative shrink-0">
                    <n.icon className="size-4 opacity-90" />
                    {n.to === '/users' && c && pendingCount > 0 && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-gold" />}
                  </span>
                  <Fade hidden={c}>{n.label}</Fade>
                  {n.to === '/users' && !c && pendingCount > 0 && (
                    <span
                      className="ml-auto rounded-full bg-gold px-1.5 text-[10px] leading-4 font-semibold text-forest"
                      title={`${pendingCount} sign-up${pendingCount === 1 ? '' : 's'} waiting for approval`}
                    >
                      {pendingLabel}
                    </span>
                  )}
                </Link>
              ))}
            </nav>
          </div>
        )
      })}

      <div className="mt-auto space-y-3 p-3">
        {seesDevices && (
          <div
            className={cn('flex items-center justify-between px-1 text-[11px] text-forest-fg/70', c && 'justify-center')}
            title={c ? `${online} / ${fleet ?? '–'} devices online` : undefined}
          >
            <span className="flex items-center gap-2">
              <span className={cn('size-1.5 shrink-0 rounded-full', online ? 'bg-[#8fc46a]' : 'bg-danger')} />
              {!c && <Fade hidden={c}>Fleet status</Fade>}
            </span>
            {!c && (
              <Fade hidden={c} className="font-semibold text-forest-fg">
                {online} / {fleet ?? '–'} online
              </Fade>
            )}
          </div>
        )}
        <UserMenu compact={c} />
      </div>
    </div>
  )
}

const ITEM = 'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 outline-none data-[highlighted]:bg-muted'

const SETTINGS_ITEMS = [
  { to: '/profile', label: 'Profile', icon: UserIcon },
  { to: '/docs', label: 'Documentation', icon: BookOpen },
] as const

function UserMenu({ compact }: { compact: boolean }) {
  const user = useCurrentUser()
  const navigate = useNavigate()
  if (!user) return null
  const full = user.displayName
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cn(
          'flex w-full items-center gap-2.5 rounded-lg bg-white/5 text-left transition-[padding] duration-300 hover:bg-white/10',
          compact ? 'justify-center p-1.5' : 'p-2.5',
        )}
        aria-label="Account menu"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-forest-fg text-[11px] font-semibold text-forest">{initials(full)}</span>
        {!compact && (
          <>
            <Fade hidden={compact} className="flex-1">
              <span className="block truncate text-xs font-semibold">{full}</span>
              <span className="block truncate text-[11px] text-forest-fg/70">{user.email}</span>
            </Fade>
            <ChevronsUpDown className="size-4 shrink-0 opacity-70" />
          </>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side={compact ? 'right' : 'top'}
          align={compact ? 'end' : 'start'}
          sideOffset={8}
          className="anim-pop z-[60] w-56 rounded-lg border border-border bg-surface p-1 text-sm text-fg shadow-xl"
        >
          <DropdownMenu.Label className="px-2 py-1.5 text-[11px] text-fg-muted">Signed in as {ROLE_LABEL[user.role]}</DropdownMenu.Label>
          {/* Settings groups account-level pages; add new entries to SETTINGS_ITEMS. */}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={cn(ITEM, 'data-[state=open]:bg-muted')}>
              <Settings className="size-4" /> Settings
              <ChevronRight className="ml-auto size-4 text-fg-muted" />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} alignOffset={-4} className="anim-pop z-[61] w-48 rounded-lg border border-border bg-surface p-1 text-sm text-fg shadow-xl">
                {SETTINGS_ITEMS.map((it) => (
                  <DropdownMenu.Item key={it.to} onSelect={() => navigate({ to: it.to })} className={ITEM}>
                    <it.icon className="size-4" /> {it.label}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item
            onSelect={async () => {
              await signOut()
              navigate({ to: '/login', viewTransition: { types: ['sign-out'] } })
            }}
            className={cn(ITEM, 'text-danger')}
          >
            <LogOut className="size-4" /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
