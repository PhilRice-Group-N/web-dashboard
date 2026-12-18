import { QueryClient, QueryClientProvider, useInfiniteQuery } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { RunsPage, RunStatus } from '@/api/runs'
import ResultsPage from './ResultsPage'

const { capturedOptions, mockPages } = vi.hoisted(() => ({
  capturedOptions: [] as Array<Record<string, unknown>>,
  mockPages: { current: [] as RunsPage[] },
}))

vi.mock('@tanstack/react-query', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-query')>()
  return {
    ...actual,
    useInfiniteQuery: vi.fn((options: Record<string, unknown>) => {
      capturedOptions.push(options)
      return {
        data: mockPages.current.length > 0 ? { pages: mockPages.current, pageParams: [null] } : undefined,
        isLoading: false,
        isFetchingNextPage: false,
        hasNextPage: false,
        fetchNextPage: vi.fn(),
        refetch: vi.fn(),
      }
    }),
  }
})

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

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...props }: { children?: unknown; [key: string]: unknown }) => createElement('a', props, children as never),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))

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
  it('wires refetchInterval (5s while processing, 30s when settled) and renders loaded runs', () => {
    capturedOptions.length = 0
    mockPages.current = [
      {
        items: [makeRun({ run_id: 'run-1', status: 'succeeded', sealed: true }), makeRun({ run_id: 'run-2', status: 'succeeded', sealed: true })],
        next_after: null,
      },
    ]

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ResultsPage)))

    expect(useInfiniteQuery).toHaveBeenCalled()
    expect(html).toContain('Showing <b class="text-fg">2</b> loaded runs')

    const opts = capturedOptions.at(-1)
    expect(typeof opts?.refetchInterval).toBe('function')
    const refetchInterval = opts?.refetchInterval as (q: { state: { data?: { pages: RunsPage[] } } }) => number

    expect(refetchInterval({ state: { data: { pages: [{ items: [makeRun({ status: 'running', sealed: false })], next_after: null }] } } })).toBe(5_000)
    expect(refetchInterval({ state: { data: { pages: [{ items: [makeRun({ status: 'succeeded', sealed: true })], next_after: null }] } } })).toBe(30_000)
  })

  it('renders the experimental chalkiness label', () => {
    mockPages.current = []
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ResultsPage)))
    expect(html).toContain('Experimental model output — not a validated chalkiness measurement.')
  })
})
