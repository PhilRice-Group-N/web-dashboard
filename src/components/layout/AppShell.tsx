import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { Dialog } from 'radix-ui'
import { Bell, ChevronRight, Menu, Moon, Search, Sun } from 'lucide-react'
import { REGIONS } from '@/mocks/seed'
import { useUi } from '@/store'
import { cn } from '@/lib/utils'
import { useIsCompact } from '@/lib/useMediaQuery'
import { SidebarContent } from './Sidebar'
import { navFor } from './nav'
import { canAccess, useCurrentUser, useSession } from '@/auth'
import { CommandSearch } from './CommandSearch'
import { BackendStatus } from './BackendStatus'

const ShellCtx = createContext<{ openNav: () => void; openSearch: () => void }>({ openNav: () => {}, openSearch: () => {} })

export function AppShell() {
  const compact = useIsCompact()
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const toggleSidebar = useUi((s) => s.toggleSidebar)
  const [navOpen, setNavOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const path = useRouterState({ select: (s) => s.location.pathname })
  const user = useCurrentUser()
  const canSearch = !!user && canAccess(user.role, '/results')
  useSessionWatcher()

  useEffect(() => setNavOpen(false), [path])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (canSearch && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canSearch])

  return (
    <ShellCtx.Provider value={{ openNav: () => setNavOpen(true), openSearch: () => setSearchOpen(true) }}>
      <div className="flex min-h-dvh">
        {!compact && (
          <aside
            className={cn(
              'sticky top-0 h-dvh shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none',
              collapsed ? 'w-[68px]' : 'w-[232px]',
            )}
            style={{ viewTransitionName: 'app-sidebar' }}
          >
            <SidebarContent variant="rail" collapsed={collapsed} onToggle={toggleSidebar} />
          </aside>
        )}
        {compact && (
          <Dialog.Root open={navOpen} onOpenChange={setNavOpen}>
            <Dialog.Portal>
              <Dialog.Overlay className="anim-overlay fixed inset-0 z-50 bg-black/40" />
              <Dialog.Content className="anim-drawer-left fixed inset-y-0 left-0 z-50 w-[272px] max-w-[85vw] pt-[env(safe-area-inset-top)] shadow-2xl focus:outline-none">
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <Dialog.Description className="sr-only">Main navigation menu</Dialog.Description>
                <SidebarContent variant="drawer" onToggle={() => setNavOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
        <div className="flex min-w-0 flex-1 flex-col pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0" style={{ viewTransitionName: 'app-main' }}>
          <Outlet />
        </div>
      </div>
      {compact && <MobileTabBar />}
      {canSearch && <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />}
    </ShellCtx.Provider>
  )
}

/** Leaves the dashboard if the session stops being active (signed out in another tab, token expired, account deactivated). */
function useSessionWatcher() {
  const state = useSession((s) => s.state)
  const navigate = useNavigate()
  const href = useRouterState({ select: (s) => s.location.href })
  useEffect(() => {
    if (state.status === 'signed_out') navigate({ to: '/login', search: state.notice === 'expired' ? { redirect: href } : {}, viewTransition: { types: ['sign-out'] } })
    else if (state.status === 'pending' || state.status === 'inactive' || state.status === 'unavailable') navigate({ to: '/account' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to session changes
  }, [state, navigate])
}

function MobileTabBar() {
  const { openNav } = useContext(ShellCtx)
  const tabs = navFor(useCurrentUser()?.role).filter((n) => n.mobileTab)
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      style={{ viewTransitionName: 'app-tabbar' }}
      aria-label="Primary"
    >
      <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
        {tabs.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] font-medium text-fg-muted"
            activeProps={{ className: '!text-primary' }}
          >
            <n.icon className="size-5" />
            {n.label}
          </Link>
        ))}
        <button type="button" onClick={openNav} className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] font-medium text-fg-muted">
          <Menu className="size-5" />
          More
        </button>
      </div>
    </nav>
  )
}

export function Topbar({
  title,
  subtitle,
  breadcrumb,
  actions,
  hideRegion,
}: {
  title: string
  subtitle?: string
  breadcrumb?: { label: string; to?: string }[]
  actions?: ReactNode
  hideRegion?: boolean
}) {
  const { openNav, openSearch } = useContext(ShellCtx)
  const compact = useIsCompact()
  const { region, setRegion, theme, toggleTheme } = useUi()
  const user = useCurrentUser()
  const canSearch = !!user && canAccess(user.role, '/results')

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur" style={{ viewTransitionName: 'app-topbar' }}>
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        {/* On desktop the collapse toggle lives inside the sidebar; phones/tablets need a menu button here to open the drawer. */}
        {compact && (
          <button
            type="button"
            onClick={openNav}
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-fg-muted hover:text-fg"
            aria-label="Open navigation"
          >
            <Menu className="size-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          {breadcrumb ? (
            <nav className="flex items-center gap-1.5 truncate text-sm text-fg-muted" aria-label="Breadcrumb">
              {breadcrumb.map((b, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight className="size-3.5" />}
                  {b.to ? (
                    <Link to={b.to} className="hover:text-fg">
                      {b.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-fg">{b.label}</span>
                  )}
                </span>
              ))}
            </nav>
          ) : (
            <>
              <h1 className="truncate font-serif text-xl leading-tight sm:text-2xl">{title}</h1>
              {subtitle && <p className="hidden truncate text-xs text-fg-muted sm:block">{subtitle}</p>}
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <BackendStatus />
          {canSearch && (
            <button
              type="button"
              onClick={openSearch}
              className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-xs text-fg-muted hover:text-fg md:w-56"
              aria-label="Search scans and devices"
            >
              <Search className="size-4" />
              <span className="hidden flex-1 text-left md:inline">Search scans, devices…</span>
            </button>
          )}
          {canSearch && !hideRegion && (
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              aria-label="Region"
              className="hidden h-9 max-w-40 rounded-lg border border-border bg-surface px-2.5 text-xs md:block"
            >
              <option value="all">All regions</option>
              {REGIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="relative hidden size-9 items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:text-fg sm:flex"
            aria-label="Notifications"
          >
            <Bell className="size-4" />
            <span className="absolute top-2 right-2 size-1.5 rounded-full bg-danger" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex size-9 items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:text-fg"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          {actions}
        </div>
      </div>
    </header>
  )
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cn('mx-auto w-full max-w-[1440px] flex-1 space-y-4 p-4 sm:space-y-5 sm:p-6', className)}>{children}</main>
}
