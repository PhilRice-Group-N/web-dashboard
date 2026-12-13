import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { sha256Hex } from '@/lib/sha256'
import { mock as captureMock } from './capture'
import { ApiError } from './http'
import { mock, pairErrorMessage, REPLAY_MANIFEST_CONTENT, type ImagePair } from './pairs'

vi.mock('./util', async (importOriginal) => ({ ...(await importOriginal<typeof import('./util')>()), mockLatency: () => Promise.resolve() }))

const ME = '11111111-1111-4111-8111-111111111111'
const SESSION_ID = '33333333-3333-4333-8333-000000000001'
const PAIR_ID = '33333333-3333-4333-8333-000000000002'
const signIn = (role: Role, id = ME) => useSession.getState().set({ status: 'active', user: { id, displayName: 'Qa Tester', email: 'qa.tester@example.com', role } })

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

/** Minimal PNG header (signature + IHDR) the demo probe reads; `tag` makes otherwise equal files distinct. */
const png = (width: number, height: number, colorType: number, tag = 0) => {
  const b = new Uint8Array(34)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer)
  v.setUint32(16, width)
  v.setUint32(20, height)
  b[24] = 8
  b[25] = colorType
  b[33] = tag
  return new Blob([b], { type: 'image/png' })
}
const RGB = 2
const GRAY = 0
const RGBA = 6

/** Minimal JPEG: SOI + SOF0 with `components` channels. */
const jpeg = (width: number, height: number, components: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 8, height >> 8, height & 0xff, width >> 8, width & 0xff, components, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0])], {
    type: 'image/jpeg',
  })

const apiErr = (status: number, code: string, message: string, details: Record<string, unknown> = {}) => new ApiError(message, status, code, 'req-1', details)

describe('live uploadPair()', () => {
  let pairs: typeof import('./pairs')
  let calls: { method: string; path: string; init: RequestInit }[]
  let respond: () => Response

  const pairRes = (status: number): Response =>
    new Response(
      JSON.stringify({
        image_pair_id: PAIR_ID,
        session_id: SESSION_ID,
        frame_index: 3,
        rgb_sha256: '1'.repeat(64),
        nir_sha256: null,
        width_px: 64,
        height_px: 48,
        pairing_method: 'manual_pairing',
        captured_at: null,
        source_manifest_sha256: '3'.repeat(64),
        qc_status: 'flagged',
        qc_report: { genuine: false },
        ingested_via: 'api_upload',
        created_at: '2026-12-13T08:00:00Z',
      } satisfies ImagePair),
      { status, headers: { 'Content-Type': 'application/json' } },
    )

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    pairs = await import('./pairs')
    calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const u = new URL(url, 'http://x')
        calls.push({ method: init.method ?? 'GET', path: u.pathname, init })
        return respond()
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('posts multipart rgb, nir, manifest and a JSON-string metadata field without a manual Content-Type', async () => {
    respond = () => pairRes(201)
    const rgb = new File([png(64, 48, RGB)], 'kernels.png', { type: 'image/png' })
    const nir = new File([png(64, 48, GRAY)], 'kernels-nir.png', { type: 'image/png' })
    const pair = await pairs.uploadPair(SESSION_ID, { rgb, nir, frameIndex: 3 })

    expect(pair.image_pair_id).toBe(PAIR_ID)
    expect(calls).toHaveLength(1)
    const { method, path, init } = calls[0]!
    expect(method).toBe('POST')
    expect(path).toBe(`/v1/sessions/${SESSION_ID}/pairs`)
    expect(new Headers(init.headers).has('Content-Type')).toBe(false)

    const form = init.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect([...form.keys()]).toEqual(['rgb', 'nir', 'manifest', 'metadata'])
    expect((form.get('rgb') as File).name).toBe('kernels.png')
    expect((form.get('nir') as File).name).toBe('kernels-nir.png')

    const rawMeta = form.get('metadata')
    expect(typeof rawMeta).toBe('string')
    const meta = JSON.parse(rawMeta as string)
    expect(Object.keys(meta).sort()).toEqual(['frame_index', 'pairing_method', 'source_manifest_sha256'])
    expect(meta.frame_index).toBe(3)
    expect(typeof meta.frame_index).toBe('number')
    expect(meta.pairing_method).toBe('manual_pairing')

    const manifestBytes = new Uint8Array(await (form.get('manifest') as Blob).arrayBuffer())
    expect(new TextDecoder().decode(manifestBytes)).toBe(REPLAY_MANIFEST_CONTENT)
    expect(meta.source_manifest_sha256).toBe(await sha256Hex(manifestBytes))
  })

  it('omits the nir part when no NIR image is given', async () => {
    respond = () => pairRes(201)
    await pairs.uploadPair(SESSION_ID, { rgb: png(64, 48, RGB), frameIndex: 0 })
    const form = calls[0]!.init.body as FormData
    expect([...form.keys()]).toEqual(['rgb', 'manifest', 'metadata'])
    expect((form.get('rgb') as File).name).toBe('rgb.png')
  })

  it('treats 201 (new pair) and 200 (identical retry) the same', async () => {
    const input = { rgb: png(64, 48, RGB), frameIndex: 3 }
    respond = () => pairRes(201)
    const first = await pairs.uploadPair(SESSION_ID, input)
    respond = () => pairRes(200)
    const again = await pairs.uploadPair(SESSION_ID, input)
    expect(again).toEqual(first)
    const metas = calls.map((c) => (c.init.body as FormData).get('metadata'))
    expect(metas[0]).toBe(metas[1])
  })

  it('turns the error envelope into an ApiError', async () => {
    respond = () => new Response(JSON.stringify({ error: 'immutable_record', message: 'This image pair slot is immutable.', request_id: 'req-9' }), { status: 409 })
    const e = await catchErr(pairs.uploadPair(SESSION_ID, { rgb: png(64, 48, RGB), frameIndex: 3 }))
    expect(e).toMatchObject({ name: 'ApiError', status: 409, code: 'immutable_record', requestId: 'req-9' })
  })
})

describe('pairErrorMessage()', () => {
  it('explains a 409 frame conflict', () => {
    expect(pairErrorMessage(apiErr(409, 'immutable_record', 'This image pair slot is immutable.'))).toMatch(/different image was already uploaded for this frame/)
  })

  it('explains an RGBA image for both 415 and 422', () => {
    expect(pairErrorMessage(apiErr(415, 'unsupported_media_type', 'Unsupported image color mode or bit depth.'))).toMatch(/without an alpha channel/)
    const v = apiErr(422, 'validation_error', 'Request validation failed.', { errors: [{ msg: 'Value error, RGBA images are not accepted' }] })
    expect(pairErrorMessage(v)).toMatch(/without an alpha channel/)
  })

  it('explains an RGB/NIR size mismatch, with dimensions when the server sends them', () => {
    const withDims = apiErr(422, 'pair_dimension_mismatch', 'RGB and NIR image dimensions must match.', { rgb_dimensions: [64, 48], nir_dimensions: [32, 24] })
    expect(pairErrorMessage(withDims)).toBe('RGB (64×48) and NIR (32×24) images must have the exact same pixel dimensions.')
    expect(pairErrorMessage(apiErr(422, 'validation_error', 'RGB and NIR image dimensions must match.'))).toBe('The RGB and NIR images must have the exact same pixel dimensions.')
  })

  it('explains a wrong image format', () => {
    expect(pairErrorMessage(apiErr(415, 'unsupported_media_type', 'Unsupported image media type.'))).toMatch(/Upload a PNG or JPEG/)
    expect(pairErrorMessage(apiErr(422, 'validation_error', 'Unsupported format: image/gif'))).toBe('Unsupported image format. Upload a PNG or JPEG image.')
  })

  it('explains a missing or mismatched manifest', () => {
    const e = apiErr(422, 'validation_error', 'dataset_replay sessions require both manifest and source_manifest_sha256.')
    expect(pairErrorMessage(e)).toMatch(/manifest is missing or did not match/)
  })

  it('explains identical RGB and NIR files', () => {
    expect(pairErrorMessage(apiErr(422, 'validation_error', 'RGB and NIR originals must have distinct content digests.'))).toMatch(/cannot be the same file/)
  })

  it('handles network errors and non-API errors', () => {
    expect(pairErrorMessage(apiErr(0, 'network_error', 'x'))).toMatch(/Can’t reach the GrainVision server/)
    expect(pairErrorMessage(new Error('boom'))).toBe('boom')
  })
})

describe('mock pair store (same rules as api-server#70)', () => {
  let manifest: Blob
  let manifestSha256: string
  let sessionId: string
  let n = 0

  beforeEach(async () => {
    mock.reset()
    captureMock.reset()
    signIn('operator')
    const bytes = new TextEncoder().encode(REPLAY_MANIFEST_CONTENT)
    manifest = new Blob([bytes])
    manifestSha256 = await sha256Hex(bytes)
    n += 1
    const id = (k: number) => `44444444-4444-4444-8444-${String(n * 10 + k).padStart(12, '0')}`
    const sample = await captureMock.createSample({ sample_id: id(1), sample_code: `PAIR-${n}`, is_pilot: true })
    const session = await captureMock.createSession({ session_id: id(2), sample_id: sample.sample_id, capture_source: 'dataset_replay', started_at: '2026-12-13T08:00:00.000Z' })
    sessionId = session.session_id
  })

  const upload = (rgb: Blob, nir: Blob | null, frameIndex = 0) => mock.uploadPair(sessionId, { rgb, nir, frameIndex, manifest, manifestSha256 })

  it('stores a valid RGB + grayscale NIR pair', async () => {
    const pair = await upload(png(64, 48, RGB), png(64, 48, GRAY))
    expect(pair).toMatchObject({ session_id: sessionId, frame_index: 0, width_px: 64, height_px: 48, pairing_method: 'manual_pairing', source_manifest_sha256: manifestSha256 })
    expect(pair.rgb_sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(pair.nir_sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(mock.getPairSync(pair.image_pair_id)?.pair).toEqual(pair)
  })

  it('accepts an RGB JPEG in a dataset_replay session', async () => {
    const pair = await upload(jpeg(40, 30, 3), null)
    expect(pair).toMatchObject({ width_px: 40, height_px: 30, nir_sha256: null })
  })

  it('rejects an RGBA PNG', async () => {
    const e = await catchErr(upload(png(64, 48, RGBA), null))
    expect(e).toMatchObject({ status: 415, code: 'unsupported_media_type' })
    expect(pairErrorMessage(e)).toMatch(/without an alpha channel/)
  })

  it('rejects a file that is neither PNG nor JPEG', async () => {
    const gif = new Blob([new TextEncoder().encode('GIF89a\x01\x00\x01\x00')])
    const e = await catchErr(upload(gif, null))
    expect(e).toMatchObject({ status: 415, code: 'unsupported_media_type' })
    expect(pairErrorMessage(e)).toMatch(/Upload a PNG or JPEG/)
  })

  it('rejects NIR whose dimensions differ from RGB', async () => {
    const e = await catchErr(upload(png(64, 48, RGB), png(32, 24, GRAY)))
    expect(e).toMatchObject({ status: 422, code: 'pair_dimension_mismatch', details: { rgb_dimensions: [64, 48], nir_dimensions: [32, 24] } })
    expect(pairErrorMessage(e)).toBe('RGB (64×48) and NIR (32×24) images must have the exact same pixel dimensions.')
  })

  it('rejects the same file as both RGB and NIR', async () => {
    const same = png(64, 48, RGB)
    const e = await catchErr(upload(same, same))
    expect(e).toMatchObject({ status: 422, code: 'validation_error' })
    expect(pairErrorMessage(e)).toMatch(/cannot be the same file/)
  })

  it('rejects a replay upload without its manifest', async () => {
    const e = await catchErr(mock.uploadPair(sessionId, { rgb: png(64, 48, RGB), frameIndex: 0 }))
    expect(e).toMatchObject({ status: 422, code: 'validation_error' })
    expect(pairErrorMessage(e)).toMatch(/manifest is missing/)
  })

  it('returns the same pair for an identical retry', async () => {
    const rgb = png(64, 48, RGB)
    const nir = png(64, 48, GRAY)
    const first = await upload(rgb, nir, 2)
    const again = await upload(rgb, nir, 2)
    expect(again).toEqual(first)
  })

  it('refuses a different file for the same frame with 409, but allows it on a new frame', async () => {
    await upload(png(64, 48, RGB, 1), null, 0)
    const e = await catchErr(upload(png(64, 48, RGB, 2), null, 0))
    expect(e).toMatchObject({ status: 409, code: 'immutable_record' })
    expect(pairErrorMessage(e)).toMatch(/different image was already uploaded/)
    const other = await upload(png(64, 48, RGB, 2), null, 1)
    expect(other.frame_index).toBe(1)
  })

  it('lets only the uploader replay a frame, and keeps evaluators out', async () => {
    const rgb = png(64, 48, RGB)
    await upload(rgb, null, 0)
    signIn('admin', '55555555-5555-4555-8555-555555555555')
    expect(await catchErr(upload(rgb, null, 0))).toMatchObject({ status: 403, code: 'forbidden' })
    signIn('evaluator')
    expect(await catchErr(upload(rgb, null, 5))).toMatchObject({ status: 403, code: 'forbidden' })
  })
})
