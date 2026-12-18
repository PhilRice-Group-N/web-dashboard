import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import ScanDetailPage from './ScanDetailPage'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...props }: { children?: unknown; [key: string]: unknown }) => createElement('a', props, children as never),
  useParams: () => ({ scanId: 'scan-1' }),
}))

describe('ScanDetailPage', () => {
  it('renders the experimental chalkiness label on the chalkiness card', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['scan', 'scan-1'], {
      id: 'scan-1',
      status: 'graded',
      createdAt: '2026-12-18T00:00:00Z',
      deviceId: 'dev-1',
      cultivar: 'NSIC Rc 222',
      model: { config: null, arm: 'a' },
      chalk: {
        count_chalky_pct: 12.5,
        mean_r_chalk: 0.145,
        chalky_count: 5,
        kernel_count: 40,
        borderline_count: 2,
      },
      kernels: [],
    })

    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ScanDetailPage)))
    expect(html).toContain('Experimental model output — not a validated chalkiness measurement.')
  })
})
