// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunStatus } from '@/api/runs'
import type { Scan } from '@/api/types'
import { LiveRunPreview, ScanPreview } from './ScanPreview'

const getScanMock = vi.fn()
const getRunAssetMock = vi.fn()

vi.mock('@/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api')>()
  return { ...actual, getScan: (...args: unknown[]) => getScanMock(...args) }
})

vi.mock('@/api/runs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/runs')>()
  return { ...actual, getRunAsset: (...args: unknown[]) => getRunAssetMock(...args) }
})

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...props }: { children: ReactNode }) => <a {...props}>{children}</a>,
}))

function makeScan(id: string, rgbAsset: string, width = 1600, height = 900): Scan {
  return {
    id,
    deviceId: 'dev-1',
    operator: 'op',
    capturedAt: '2026-12-14T00:00:00Z',
    cultivar: 'nsrc-rc222',
    model: { config: 1, name: 'm1' },
    pairs: 1,
    seed: 1,
    status: 'graded',
    kernels: [],
    live: {
      imageSize: { width, height },
      assets: { rgb: rgbAsset },
      masks: {},
    },
  } as unknown as Scan
}

function makeRun(run_id: string): RunStatus {
  return {
    run_id,
    status: 'succeeded',
    sealed: true,
    model_arm: 'arm_1',
    created_at: '2026-12-14T00:00:00Z',
  } as unknown as RunStatus
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20))
  })
}

describe('ScanPreview & LiveRunPreview', () => {
  let container: HTMLDivElement
  let root: Root
  let qc: QueryClient

  beforeEach(() => {
    vi.clearAllMocks()
    let counter = 0
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => `blob:mock-${++counter}`),
      revokeObjectURL: vi.fn(),
    })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  const renderUi = async (ui: ReactNode) => {
    await act(async () => {
      root.render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
    })
    await flush()
  }

  it('requests correct asset path, sets container aspectRatio from imageSize, and renders overlay canvas', async () => {
    getRunAssetMock.mockResolvedValueOnce(new Blob(['a']))
    await renderUi(<ScanPreview scan={makeScan('run-a', '/runs/run-a/rgb.png', 1600, 900)} onClose={() => {}} />)

    expect(getRunAssetMock).toHaveBeenCalledWith('/runs/run-a/rgb.png', expect.any(AbortSignal))
    const img = document.body.querySelector('img')
    expect(img?.getAttribute('src')).toBe('blob:mock-1')
    expect(document.body.querySelector('canvas')).toBeTruthy()
    const wrapper = img?.closest('[style]') as HTMLElement | null
    expect(wrapper?.style.aspectRatio).toBe('1600 / 900')
  })

  it('rerendering with run B hides A URL on first commit and shows B URL after resolve', async () => {
    let resolveB!: (b: Blob) => void
    const bPromise = new Promise<Blob>((r) => {
      resolveB = r
    })
    getRunAssetMock.mockResolvedValueOnce(new Blob(['a'])).mockReturnValueOnce(bPromise)
    await renderUi(<ScanPreview scan={makeScan('run-a', '/runs/run-a/rgb.png')} onClose={() => {}} />)
    expect(document.body.querySelector('img')?.getAttribute('src')).toBe('blob:mock-1')

    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <ScanPreview scan={makeScan('run-b', '/runs/run-b/rgb.png')} onClose={() => {}} />
        </QueryClientProvider>,
      )
    })
    expect(document.body.querySelector('img')).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1')

    resolveB(new Blob(['b']))
    await flush()
    expect(getRunAssetMock).toHaveBeenCalledWith('/runs/run-b/rgb.png', expect.any(AbortSignal))
    expect(document.body.querySelector('img')?.getAttribute('src')).toBe('blob:mock-2')
  })

  it('shows fallback text and no img when getRunAsset rejects', async () => {
    getRunAssetMock.mockRejectedValueOnce(new Error('Network down'))
    await renderUi(<ScanPreview scan={makeScan('run-err', '/runs/run-err/rgb.png')} onClose={() => {}} />)

    expect(document.body.querySelector('img')).toBeNull()
    expect(document.body.textContent).toContain('Network down')
  })

  it('shows simulated illustration caption for mock scan without live data', async () => {
    const mockScan = { ...makeScan('mock-1', ''), live: undefined }
    await renderUi(<ScanPreview scan={mockScan} onClose={() => {}} />)
    expect(document.body.textContent).toContain('Simulated illustration — not a captured image')
  })

  it('LiveRunPreview fetches scan and renders RealScanImage for eligible run', async () => {
    getScanMock.mockResolvedValueOnce(makeScan('run-live', '/runs/run-live/rgb.png', 1200, 800))
    getRunAssetMock.mockResolvedValueOnce(new Blob(['live']))
    await renderUi(<LiveRunPreview run={makeRun('run-live')} onClose={() => {}} />)

    expect(getScanMock).toHaveBeenCalledWith('run-live')
    expect(document.body.querySelector('img')?.getAttribute('src')).toBe('blob:mock-1')
  })

  it('LiveRunPreview shows explicit unavailable text when live scan has no rgb asset', async () => {
    getScanMock.mockResolvedValueOnce(makeScan('run-no-rgb', ''))
    await renderUi(<LiveRunPreview run={makeRun('run-no-rgb')} onClose={() => {}} />)

    expect(document.body.querySelector('img')).toBeNull()
    expect(document.body.textContent).toContain('Captured RGB image unavailable for this run.')
  })
})
