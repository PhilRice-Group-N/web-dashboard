import { focusManager, InfiniteQueryObserver, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as runsApi from '@/api/runs'
import type { RunsPage, RunStatus } from '@/api/runs'
import ResultsPage, { resultsRefetchInterval } from './ResultsPage'

vi.hoisted(() => {
  if (typeof globalThis.window === 'undefined') {
    ;(globalThis as Record<string, unknown>).window = {}
  }
})

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...props }: { children?: unknown; [key: string]: unknown }) => createElement('a', props, children as never),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))

vi.mock('@/api/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/http')>()
  return { ...actual, USE_MOCKS: false }
})

vi.mock('@/auth/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/auth/session')>()
  return {
    ...actual,
    useAuth: () => ({ mode: 'live', user: { id: 'u1', email: 'test@example.com', role: 'researcher' } }),
    useCurrentUser: () => ({ id: 'u1', email: 'test@example.com', role: 'researcher' }),
    isLiveAuth: () => true,
  }
})

vi.mock('@/api/devices', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/devices')>()
  return { ...actual, useDevices: () => ({ data: [] }) }
})

vi.mock('@/api/capture', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/capture')>()
  return { ...actual, useCultivars: () => ({ data: [] }), listAllCultivars: async () => [] }
})

function makeRun(overrides: Partial<RunStatus> = {}): RunStatus {
  return {
    run_id: 'run-1',
    status: 'succeeded',
    sealed: true,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:01:00Z',
    device_id: 'dev-1',
    sample_id: 'sample-1',
    session_id: 'sess-1',
    cultivar: 'NSIC Rc 222',
    model_arm: 'a',
    ...overrides,
  } as RunStatus
}

describe('ResultsPage', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('refetches live runs at 5s while processing, renders the new run, and switches to 30s once settled', async () => {
    vi.useFakeTimers()
    focusManager.setFocused(true)
    const page1: RunsPage = { items: [makeRun({ run_id: 'run-1', status: 'running', sealed: false })], next_after: null }
    const page2: RunsPage = {
      items: [makeRun({ run_id: 'run-1', status: 'succeeded', sealed: true }), makeRun({ run_id: 'run-2', status: 'succeeded', sealed: true })],
      next_after: null,
    }
    const listRunsSpy = vi.spyOn(runsApi, 'listRuns').mockResolvedValueOnce(page1).mockResolvedValueOnce(page2).mockResolvedValueOnce(page2)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const baseOpts = runsApi.liveRunsQueryOptions({ deviceId: 'all', cultivarId: 'all', status: 'all', from: '', to: '' })
    const observer = new InfiniteQueryObserver(client, {
      ...baseOpts,
      queryFn: () => runsApi.listRuns({}),
      refetchIntervalInBackground: true,
      refetchInterval: (q) => resultsRefetchInterval(q.state.data?.pages.flatMap((p) => p.items) ?? []),
    })

    const unsub = observer.subscribe(() => {})
    await vi.advanceTimersByTimeAsync(0)
    expect(listRunsSpy).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(5_000)
    expect(listRunsSpy).toHaveBeenCalledTimes(2)
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ResultsPage)))
    expect(html).toContain('Showing <b class="text-fg">2</b> loaded runs')

    await vi.advanceTimersByTimeAsync(5_000)
    expect(listRunsSpy).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(25_000)
    expect(listRunsSpy).toHaveBeenCalledTimes(3)

    unsub()
    client.clear()
  })

  it('returns 5s while any run is pending or processing and 30s otherwise', () => {
    expect(resultsRefetchInterval([makeRun({ status: 'queued', sealed: false })])).toBe(5_000)
    expect(resultsRefetchInterval([makeRun({ status: 'running', sealed: false })])).toBe(5_000)
    expect(resultsRefetchInterval([makeRun({ status: 'succeeded', sealed: false })])).toBe(5_000)
    expect(resultsRefetchInterval([makeRun({ status: 'succeeded', sealed: true })])).toBe(30_000)
    expect(resultsRefetchInterval([])).toBe(30_000)
  })

  it('renders the experimental chalkiness label', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ResultsPage)))
    expect(html).toContain('Experimental model output — not a validated chalkiness measurement.')
  })
})
