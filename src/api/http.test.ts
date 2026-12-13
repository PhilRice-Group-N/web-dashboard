import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, requestBlob, setTokenProvider, setUnauthorizedHandler } from './http'

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

describe('requestBlob', () => {
  const onUnauthorized = vi.fn()

  beforeEach(() => {
    onUnauthorized.mockReset()
    setTokenProvider(() => 'tok-123')
    setUnauthorizedHandler(onUnauthorized)
  })

  afterEach(() => {
    setTokenProvider(() => null)
    setUnauthorizedHandler(() => {})
    vi.unstubAllGlobals()
  })

  it('sends the bearer token without forcing Accept: application/json and returns the Blob', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    let seenUrl = ''
    let seenHeaders: Headers | null = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        seenUrl = url
        seenHeaders = new Headers(init?.headers)
        return new Response(bytes, { status: 200, headers: { 'Content-Type': 'image/png' } })
      }),
    )

    const blob = await requestBlob('/v1/runs/r1/assets/abc')
    expect(seenUrl).toBe('/v1/runs/r1/assets/abc')
    expect(seenHeaders!.get('Authorization')).toBe('Bearer tok-123')
    expect(seenHeaders!.get('Accept')).toBeNull()
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe('image/png')
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes)
  })

  it('omits Authorization when auth is false or token is null and forwards custom headers and signal', async () => {
    const seen: { auth: string | null; accept: string | null; signal?: AbortSignal | null }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const h = new Headers(init?.headers)
        seen.push({ auth: h.get('Authorization'), accept: h.get('Accept'), signal: init?.signal })
        return new Response('a,b\n1,2\n', { status: 200, headers: { 'Content-Type': 'text/csv' } })
      }),
    )

    const ac = new AbortController()
    await requestBlob('/v1/runs/r1/export.csv', { auth: false, headers: { Accept: 'text/csv' }, signal: ac.signal })
    setTokenProvider(() => null)
    await requestBlob('/v1/runs/r1/export.csv')

    expect(seen[0]).toEqual({ auth: null, accept: 'text/csv', signal: ac.signal })
    expect(seen[1]!.auth).toBeNull()
  })

  it('turns a JSON error envelope into ApiError with details and requestId', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: 'not_found',
              message: 'Asset not found.',
              request_id: 'req-42',
              details: { sha256: 'deadbeef' },
            }),
            { status: 404, headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'req-hdr' } },
          ),
      ),
    )

    const err = await catchErr(requestBlob('/v1/runs/r1/assets/deadbeef'))
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({
      status: 404,
      code: 'not_found',
      message: 'Asset not found.',
      requestId: 'req-42',
      details: { sha256: 'deadbeef' },
    })
  })

  it('falls back to http_<status> and X-Request-ID when error body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html', 'X-Request-ID': 'req-502' } })),
    )

    const err = await catchErr(requestBlob('/v1/runs/r1/assets/abc'))
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 502, code: 'http_502', requestId: 'req-502' })
  })

  it('triggers onUnauthorized on 401 when authenticated, but not when auth is false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'not_authenticated', message: 'Authentication required.', request_id: 'req-1' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    )

    const err1 = await catchErr(requestBlob('/v1/runs/r1/assets/abc'))
    expect(err1).toMatchObject({ status: 401, code: 'not_authenticated' })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)

    await catchErr(requestBlob('/v1/runs/r1/assets/abc', { auth: false }))
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('throws a network_error ApiError when fetch rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    const err = await catchErr(requestBlob('/v1/runs/r1/assets/abc'))
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 0, code: 'network_error' })
  })
})
