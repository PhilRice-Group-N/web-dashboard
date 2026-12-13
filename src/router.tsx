import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet, redirect } from '@tanstack/react-router'
import { getAnalytics, getResultsSummary, getScan, listDevices, listScans, listSuggestions, USE_MOCKS } from '@/api'
import { evaluatorAssignmentsQueryOptions } from '@/api/evaluation'
import { getRunSweep, getSampleSummary, liveRunsQueryOptions } from '@/api/runs'
import { NotFound } from '@/components/layout/NotFound'
import { RouteError } from '@/components/layout/RouteError'
import { useAnalytics } from '@/features/analytics/store'
import { queryClient } from '@/lib/queryClient'
import { useUi } from '@/store'
import { canAccess, ensureSession, homeFor, type GuardedPage } from '@/auth'
import type { ResultsQuery } from '@/api/types'

/*
 * Loaders prefetch each page's data into the query cache *before* the route renders.
 * Combined with view transitions this means pages fade in fully populated instead of
 * flashing skeletons. Query keys here must match the ones the pages use.
 */
const q = queryClient
const devicesQuery = { queryKey: ['devices'], queryFn: listDevices }

// Scroll restoration comes from `scrollRestoration: true` on the router; the <ScrollRestoration /> component is deprecated.
const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFound,
})

// ---------- Public ----------
const landing = createRoute({ getParentRoute: () => rootRoute, path: '/', component: lazyRouteComponent(() => import('@/features/landing/LandingPage')) })
const about = createRoute({ getParentRoute: () => rootRoute, path: '/about', component: lazyRouteComponent(() => import('@/features/landing/AboutPage')) })
/** Sign in and sign up share one card, so switching between them animates the card instead of swapping pages. */
const authShell = createRoute({ getParentRoute: () => rootRoute, id: '_auth', component: lazyRouteComponent(() => import('@/features/auth/AuthLayout'), 'AuthShell') })
const login = createRoute({
  getParentRoute: () => authShell,
  path: '/login',
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => (typeof s.redirect === 'string' ? { redirect: s.redirect } : {}),
  component: lazyRouteComponent(() => import('@/features/auth/LoginPage')),
})
const register = createRoute({ getParentRoute: () => authShell, path: '/register', component: lazyRouteComponent(() => import('@/features/auth/RegisterPage')) })
/** Google sign-in and email-confirmation links land here. */
const authCallback = createRoute({ getParentRoute: () => rootRoute, path: '/auth/callback', component: lazyRouteComponent(() => import('@/features/auth/AuthCallbackPage')) })
/** Signed in but not allowed in: awaiting approval, deactivated, or server unavailable. */
const accountStatus = createRoute({
  getParentRoute: () => rootRoute,
  path: '/account',
  component: lazyRouteComponent(() => import('@/features/auth/AccountStatusPage')),
})
/** One docs layout for /docs and every /docs/$slug, so moving between pages keeps the header and sidebar mounted. */
const docs = createRoute({ getParentRoute: () => rootRoute, path: '/docs', component: lazyRouteComponent(() => import('@/features/docs/DocsPage')) })
const docsPage = createRoute({ getParentRoute: () => docs, path: '$slug' })

// ---------- Authenticated app ----------
const app = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ location }) => {
    const s = await ensureSession()
    if (s.status === 'signed_out' || s.status === 'loading') throw redirect({ to: '/login', search: { redirect: location.href } })
    if (s.status !== 'active') throw redirect({ to: '/account' })
    return { user: s.user }
  },
  // Sidebar fleet status. Evaluators are blinded from devices, so don't fetch for them. A failed device list
  // must not block every page: the Devices page shows its own error.
  loader: ({ context }) => (canAccess(context.user.role, '/devices') ? q.ensureQueryData(devicesQuery).catch(() => undefined) : undefined),
  // Signed-in shell (sidebar, menus) loads on demand, so public pages don't download it.
  component: lazyRouteComponent(() => import('@/components/layout/AppShell'), 'AppShell'),
})

/** Per-page role check: sends the user to their own home page if their role can't open this one. */
const allow =
  (page: GuardedPage) =>
  ({ context }: { context: { user: { role: Parameters<typeof canAccess>[0] } } }) => {
    if (!canAccess(context.user.role, page)) throw redirect({ to: homeFor(context.user.role) })
  }

export const resultsRoute = createRoute({
  getParentRoute: () => app,
  path: '/results',
  beforeLoad: allow('/results'),
  validateSearch: (s: Record<string, unknown>): { tab?: 'all' | 'attention'; sample?: string; session?: string } => ({
    ...(s.tab === 'attention' ? { tab: 'attention' } : {}),
    ...(typeof s.sample === 'string' && s.sample.trim() ? { sample: s.sample.trim() } : {}),
    ...(typeof s.session === 'string' && s.session.trim() ? { session: s.session.trim() } : {}),
  }),
  loaderDeps: ({ search }) => ({
    tab: search.tab ?? 'all',
    sample: search.sample,
    session: search.session,
  }),
  loader: ({ deps }) => {
    if (!USE_MOCKS) {
      return Promise.all([
        q.ensureInfiniteQueryData(liveRunsQueryOptions({ sampleId: deps.sample, sessionId: deps.session })).catch(() => undefined),
        q.ensureQueryData({ queryKey: ['results-summary', 'live'], queryFn: () => getResultsSummary('all') }).catch(() => undefined),
      ])
    }
    const region = useUi.getState().region
    const query: ResultsQuery = { tab: deps.tab, search: '', deviceId: 'all', chalk: 'all', region }
    return Promise.all([
      q.ensureQueryData({ queryKey: ['scans', query], queryFn: () => listScans(query) }),
      q.ensureQueryData({ queryKey: ['results-summary', region], queryFn: () => getResultsSummary(region) }),
    ])
  },
  component: lazyRouteComponent(() => import('@/features/results/ResultsPage')),
})
export const scanRoute = createRoute({
  getParentRoute: () => app,
  path: '/scans/$scanId',
  beforeLoad: allow('/scans'),
  // Don't fail the navigation on a bad id — the page renders its own error state.
  loader: async ({ params }) => {
    const scan = await q.ensureQueryData({ queryKey: ['scan', params.scanId], queryFn: () => getScan(params.scanId) }).catch(() => undefined)
    const tasks: Promise<unknown>[] = []
    if (scan?.live && scan.status === 'graded') {
      tasks.push(q.ensureQueryData({ queryKey: ['scan-sweep', params.scanId], queryFn: () => getRunSweep(params.scanId) }).catch(() => undefined))
    }
    if (!USE_MOCKS && scan?.sampleId) {
      const sampleId = scan.sampleId
      tasks.push(q.ensureQueryData({ queryKey: ['sample-summary', sampleId], queryFn: () => getSampleSummary(sampleId, { limit: 25 }) }).catch(() => undefined))
    }
    if (tasks.length) await Promise.all(tasks)
  },
  component: lazyRouteComponent(() => import('@/features/scans/ScanDetailPage')),
})
export const devicesRoute = createRoute({
  getParentRoute: () => app,
  path: '/devices',
  beforeLoad: allow('/devices'),
  validateSearch: (s: Record<string, unknown>): { device?: string } => (typeof s.device === 'string' ? { device: s.device } : {}),
  loader: () =>
    Promise.all([
      q.ensureQueryData(devicesQuery).catch(() => undefined),
      q.ensureQueryData({ queryKey: ['scans', 'devices-page'], queryFn: () => listScans({ tab: 'all', search: '', deviceId: 'all', chalk: 'all', region: 'all' }) }),
    ]),
  component: lazyRouteComponent(() => import('@/features/devices/DevicesPage')),
})
const analytics = createRoute({
  getParentRoute: () => app,
  path: '/analytics',
  beforeLoad: allow('/analytics'),
  loader: () => {
    const f = { ...useAnalytics.getState().filters, region: useUi.getState().region }
    return q.ensureQueryData({ queryKey: ['analytics', f], queryFn: () => getAnalytics(f) })
  },
  component: lazyRouteComponent(() => import('@/features/analytics/AnalyticsPage')),
})
const profile = createRoute({ getParentRoute: () => app, path: '/profile', component: lazyRouteComponent(() => import('@/features/profile/ProfilePage')) })
const testGrading = createRoute({
  getParentRoute: () => app,
  path: '/test-grading',
  beforeLoad: allow('/test-grading'),
  component: lazyRouteComponent(() => import('@/features/test-grading/TestGradingPage')),
})
/** Evaluator home: blinded rating and adjudication assignments (api-server /v1/evaluator/*). */
const tasks = createRoute({
  getParentRoute: () => app,
  path: '/tasks',
  beforeLoad: allow('/tasks'),
  // Don't block navigation on an assignments fetch error — TasksPage renders its own QueryError.
  loader: () => q.ensureInfiniteQueryData(evaluatorAssignmentsQueryOptions()).catch(() => undefined),
  component: lazyRouteComponent(() => import('@/features/tasks/TasksPage')),
})
/** Admin: pending sign-ups and user management (api-server /v1/pending-accounts, /v1/users). */
const usersRoute = createRoute({
  getParentRoute: () => app,
  path: '/users',
  beforeLoad: allow('/users'),
  validateSearch: (s: Record<string, unknown>): { tab?: 'pending' | 'all' } => ({ tab: s.tab === 'all' ? 'all' : s.tab === 'pending' ? 'pending' : undefined }),
  component: lazyRouteComponent(() => import('@/features/users/UsersPage')),
})
const suggestionsRoute = createRoute({
  getParentRoute: () => app,
  path: '/suggestions',
  beforeLoad: allow('/suggestions'),
  loader: () => q.ensureQueryData({ queryKey: ['suggestions'], queryFn: listSuggestions }),
  component: lazyRouteComponent(() => import('@/features/suggestions/SuggestionsPage')),
})

const routeTree = rootRoute.addChildren([
  landing,
  about,
  authShell.addChildren([login, register]),
  authCallback,
  accountStatus,
  docs.addChildren([docsPage]),
  app.addChildren([resultsRoute, scanRoute, devicesRoute, analytics, testGrading, suggestionsRoute, tasks, profile, usersRoute]),
])

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  // Let React Query own caching; the router just triggers the prefetch on every navigation.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  // Wraps navigations in document.startViewTransition() where supported (see styles.css); others navigate instantly.
  defaultViewTransition: true,
  // Loader or render failures inside a page show a recoverable error screen instead of a blank page.
  defaultErrorComponent: RouteError,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
