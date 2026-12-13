/**
 * Image pair upload: api-server M2 route (provisional contract, app/routers/v1/pairs.py & api-server#70).
 *   POST /v1/sessions/{session_id}/pairs    upload or replay an RGB (+ optional NIR) pair    admin, researcher, operator
 *
 * Multipart parts (only these four; unknown or duplicate parts return 422):
 *   - rgb       (file, required)  3-channel RGB PNG (or JPEG for dataset_replay); RGBA is rejected
 *   - nir       (file, optional)  grayscale (8/16-bit) or RGB, same dimensions as RGB, distinct file
 *   - manifest  (file, required for dataset_replay) non-empty bytes matching metadata.source_manifest_sha256
 *   - metadata  (string field, NOT a Blob) strict JSON: frame_index, pairing_method, source_manifest_sha256,
 *               and optional rgb_sha256 / nir_sha256
 *
 * 201 = new pair; 200 = identical retry by the same user; 409 = different bytes for the same frame slot.
 * With `USE_MOCKS` the same validation and conflict rules run against an in-memory demo store.
 */
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { sha256Hex } from '@/lib/sha256'
import { mock as captureMock } from './capture'
import { ApiError, USE_MOCKS, request } from './http'
import { mockLatency, newId } from './util'

export type QcStatus = 'pending' | 'passed' | 'flagged' | 'failed'

export type PairingMethod = 'sequential_capture' | 'archival_timestamp_match' | 'manual_pairing'

/** `POST /v1/sessions/{id}/pairs` and `GET /v1/image-pairs/{pair_id}` response (`app/schemas/capture.py` `ImagePairResponse`). */
export interface ImagePair {
  image_pair_id: string
  session_id: string
  frame_index: number
  rgb_sha256: string
  nir_sha256: string | null
  width_px: number
  height_px: number
  pairing_method: string
  captured_at: string | null
  source_manifest_sha256: string | null
  qc_status: QcStatus
  qc_report: Record<string, unknown> | null
  ingested_via: string
  created_at: string
}

export interface UploadPairInput {
  rgb: Blob
  nir?: Blob | null
  frameIndex: number
  /** Optional 64-char lowercase hex SHA-256 digest of `rgb`. */
  rgbSha256?: string
  /** Optional 64-char lowercase hex SHA-256 digest of `nir` (only sent when `nir` is present). */
  nirSha256?: string
}

export interface PairMetadata {
  frame_index: number
  pairing_method: PairingMethod
  source_manifest_sha256: string
  rgb_sha256?: string
  nir_sha256?: string
}

/** Exact JSON bytes uploaded as the `manifest` part for Test Grading dataset_replay pairs. */
export const REPLAY_MANIFEST_CONTENT = JSON.stringify({
  source: 'web-dashboard',
  note: 'test grading upload, not research data',
})

const HEX64_RE = /^[0-9a-f]{64}$/
const MAX_IMAGE_PIXELS = 40_000_000

const blobName = (b: Blob, fallback: string) => ('name' in b && typeof b.name === 'string' && b.name.trim() ? b.name : fallback)

/** Builds the replay manifest blob and its exact SHA-256 hex digest. */
async function buildReplayManifest(): Promise<{ blob: Blob; sha256: string }> {
  const bytes = new TextEncoder().encode(REPLAY_MANIFEST_CONTENT)
  const sha256 = await sha256Hex(bytes)
  return { blob: new Blob([bytes], { type: 'application/json' }), sha256 }
}

/**
 * Uploads an image pair to a capture session as `multipart/form-data`.
 * Never sets `Content-Type` manually so the browser/fetch adds the multipart boundary.
 */
export async function uploadPair(sessionId: string, input: UploadPairInput): Promise<ImagePair> {
  const { blob: manifest, sha256: manifestSha256 } = await buildReplayManifest()
  if (USE_MOCKS) {
    return mock.uploadPair(sessionId, {
      ...input,
      manifest,
      manifestSha256,
    })
  }

  const metadata: PairMetadata = {
    frame_index: input.frameIndex,
    pairing_method: 'manual_pairing',
    source_manifest_sha256: manifestSha256,
  }
  if (input.rgbSha256 !== undefined) metadata.rgb_sha256 = input.rgbSha256
  if (input.nir && input.nirSha256 !== undefined) metadata.nir_sha256 = input.nirSha256

  const form = new FormData()
  form.append('rgb', input.rgb, blobName(input.rgb, 'rgb.png'))
  if (input.nir) form.append('nir', input.nir, blobName(input.nir, 'nir.png'))
  form.append('manifest', manifest, 'manifest.json')
  form.append('metadata', JSON.stringify(metadata))

  return request<ImagePair>(`/v1/sessions/${encodeURIComponent(sessionId)}/pairs`, {
    method: 'POST',
    body: form,
  })
}

/** Plain-language message for image pair upload errors. */
export function pairErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError) && !(typeof e === 'object' && e !== null && (e as ApiError).name === 'ApiError')) {
    return e instanceof Error ? e.message : 'Something went wrong while uploading the image pair.'
  }
  const err = e as ApiError
  const detailMsgs = Array.isArray(err.details.errors)
    ? (err.details.errors as { msg?: string }[])
        .map((x) => x.msg)
        .filter((x): x is string => Boolean(x))
        .join(' ')
    : ''
  const combined = `${err.message} ${detailMsgs}`

  if (err.status === 409 || err.code === 'immutable_record') {
    return 'A different image was already uploaded for this frame in this session. Reuse the original files or start a new session.'
  }
  if (err.code === 'asset_hash_mismatch') {
    return 'The uploaded file checksum did not match the expected SHA-256 digest. Try uploading again.'
  }
  if (err.status === 415 || err.code === 'unsupported_media_type') {
    if (/color mode|bit depth|rgba|alpha|3-channel/i.test(combined)) {
      return 'RGB images must be 3-channel RGB without an alpha channel (RGBA PNGs, such as screenshots or canvas exports, are rejected). Save as an RGB PNG or JPEG and try again.'
    }
    return 'Unsupported image format. Upload a PNG or JPEG image (RGB must be 3-channel RGB; NIR must be grayscale or RGB).'
  }
  if (err.status === 422 || err.code === 'validation_error') {
    if (/rgba|alpha|color mode|bit depth|3-channel/i.test(combined)) {
      return 'RGB images must be 3-channel RGB without an alpha channel (RGBA PNGs, such as screenshots or canvas exports, are rejected). Save as an RGB PNG or JPEG and try again.'
    }
    if (err.code === 'pair_dimension_mismatch' || /dimension|size mismatch|must match/i.test(combined) || 'rgb_dimensions' in err.details) {
      const rgbDims = err.details.rgb_dimensions as [number, number] | undefined
      const nirDims = err.details.nir_dimensions as [number, number] | undefined
      if (Array.isArray(rgbDims) && Array.isArray(nirDims) && rgbDims.length === 2 && nirDims.length === 2) {
        return `RGB (${rgbDims[0]}×${rgbDims[1]}) and NIR (${nirDims[0]}×${nirDims[1]}) images must have the exact same pixel dimensions.`
      }
      return 'The RGB and NIR images must have the exact same pixel dimensions.'
    }
    if (/distinct|same file/i.test(combined)) {
      return 'The RGB and NIR images cannot be the same file. Choose the matching 850 nm NIR capture or leave NIR empty.'
    }
    if (/manifest/i.test(combined)) {
      return 'The replay upload manifest is missing or did not match its SHA-256 checksum. Try uploading again.'
    }
    if (/format|media type|png|jpeg/i.test(combined)) {
      return 'Unsupported image format. Upload a PNG or JPEG image.'
    }
    const first = (err.details.errors as { msg?: string }[] | undefined)?.[0]?.msg
    return first ? `Check the upload: ${first.replace(/^Value error, /, '')}` : err.message
  }
  if (err.status === 400 || err.code === 'unreadable_image') {
    return 'One of the uploaded images could not be read or decoded. Check the file and try again.'
  }
  if (err.status === 413 || err.code === 'payload_too_large') {
    return 'The uploaded image exceeds the server size or 40 MP pixel limit.'
  }
  if (err.status === 404 || err.code === 'not_found') {
    return 'The capture session was not found. Start a new session and try again.'
  }
  if (err.status === 403 || err.code === 'forbidden') {
    return 'Your account does not have permission to upload images to this session.'
  }
  if (err.status === 503 || err.code === 'database_unavailable' || err.code === 'capture_qc_unavailable') {
    return 'The server is temporarily unavailable. Try again in a moment.'
  }
  return err.status === 0 ? 'Can’t reach the GrainVision server. Check your connection and try again.' : err.message
}

// ---------- Mock (development & tests) ----------

function fail(status: number, code: string, message: string, details: Record<string, unknown> = {}): never {
  throw new ApiError(message, status, code, `mock-${newId().slice(0, 8)}`, details)
}

const CAN_USE: Role[] = ['admin', 'researcher', 'operator']

function principal(): { id: string; role: Role } {
  const s = useSession.getState().state
  if (s.status !== 'active') return fail(401, 'not_authenticated', 'Authentication required.')
  if (!CAN_USE.includes(s.user.role)) return fail(403, 'forbidden', 'This action is not permitted.')
  return { id: s.user.id, role: s.user.role }
}

interface ImageProbe {
  width: number
  height: number
  format: 'PNG' | 'JPEG'
  mode: 'RGB' | 'L' | 'RGBA' | 'LA' | 'P' | 'CMYK'
}

/**
 * Pure-TS PNG / JPEG header probe used by the demo store so both browser and Node tests enforce
 * the server's RGBA, format and dimension rules without ever re-encoding through a canvas.
 */
function probeImageBytes(bytes: Uint8Array, role: 'rgb' | 'nir', allowJpeg: boolean): ImageProbe {
  if (bytes.byteLength === 0) fail(400, 'unreadable_image', 'Uploaded image could not be decoded.')

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A followed by IHDR chunk
  if (
    bytes.byteLength >= 26 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) {
      fail(400, 'unreadable_image', 'Uploaded image could not be decoded.')
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16, false)
    const height = view.getUint32(20, false)
    const colorType = bytes[25]!
    if (width <= 0 || height <= 0) fail(400, 'unreadable_image', 'Uploaded image could not be decoded.')
    if (width * height > MAX_IMAGE_PIXELS) fail(413, 'payload_too_large', 'Image dimensions exceed maximum allowed pixel count.')

    const modeMap: Record<number, ImageProbe['mode']> = { 0: 'L', 2: 'RGB', 3: 'P', 4: 'LA', 6: 'RGBA' }
    const mode = modeMap[colorType]
    if (!mode) fail(415, 'unsupported_media_type', 'Unsupported image color mode or bit depth.')

    if (role === 'rgb' && mode !== 'RGB') {
      fail(415, 'unsupported_media_type', `Unsupported image color mode or bit depth (${mode} rejected; RGB must be 3-channel RGB).`)
    }
    if (role === 'nir' && mode !== 'L' && mode !== 'RGB') {
      fail(415, 'unsupported_media_type', `Unsupported image color mode or bit depth (${mode} rejected for NIR).`)
    }
    return { width, height, format: 'PNG', mode }
  }

  // JPEG signature: FF D8
  if (bytes.byteLength >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    if (!allowJpeg) fail(415, 'unsupported_media_type', 'Unsupported image media type.')
    let offset = 2
    while (offset + 1 < bytes.byteLength) {
      if (bytes[offset] !== 0xff) {
        offset++
        continue
      }
      while (offset < bytes.byteLength && bytes[offset] === 0xff) offset++
      if (offset >= bytes.byteLength) break
      const marker = bytes[offset++]!
      // Standalone markers without length field (RST0-7, SOI, EOI, TEM)
      if ((marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) continue
      if (offset + 2 > bytes.byteLength) break
      const segLen = (bytes[offset]! << 8) | bytes[offset + 1]!
      if (segLen < 2 || offset + segLen > bytes.byteLength) break
      // Start Of Frame markers (baseline, progressive, etc., excluding DHT=C4, JPG=C8, DAC=CC)
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isSof && offset + 8 <= bytes.byteLength) {
        const height = (bytes[offset + 3]! << 8) | bytes[offset + 4]!
        const width = (bytes[offset + 5]! << 8) | bytes[offset + 6]!
        const components = bytes[offset + 7]!
        if (width <= 0 || height <= 0) fail(400, 'unreadable_image', 'Uploaded image could not be decoded.')
        if (width * height > MAX_IMAGE_PIXELS) fail(413, 'payload_too_large', 'Image dimensions exceed maximum allowed pixel count.')
        const mode: ImageProbe['mode'] = components === 3 ? 'RGB' : components === 1 ? 'L' : 'CMYK'
        if (role === 'rgb' && mode !== 'RGB') {
          fail(415, 'unsupported_media_type', `Unsupported image color mode or bit depth (${mode} rejected; RGB must be 3-channel RGB).`)
        }
        if (role === 'nir' && mode !== 'L' && mode !== 'RGB') {
          fail(415, 'unsupported_media_type', `Unsupported image color mode or bit depth (${mode} rejected for NIR).`)
        }
        return { width, height, format: 'JPEG', mode }
      }
      offset += segLen
    }
    fail(400, 'unreadable_image', 'Uploaded image could not be decoded.')
  }

  return fail(415, 'unsupported_media_type', 'Unsupported image media type.')
}

interface StoredMockPair {
  pair: ImagePair
  ingestedByUserId: string
  sampleId: string
}

export interface MockUploadPairInput extends UploadPairInput {
  manifest?: Blob | null
  manifestSha256?: string | null
}

export const mock = (() => {
  const byId = new Map<string, StoredMockPair>()
  const bySlot = new Map<string, StoredMockPair>()

  const reset = () => {
    byId.clear()
    bySlot.clear()
  }

  return {
    reset,
    getPairSync(id: string): StoredMockPair | null {
      return byId.get(id) ?? null
    },
    async uploadPair(sessionId: string, input: MockUploadPairInput): Promise<ImagePair> {
      await mockLatency()
      const me = principal()

      if (!Number.isInteger(input.frameIndex) || input.frameIndex < 0) {
        fail(422, 'validation_error', 'Request validation failed.', {
          errors: [{ type: 'int_parsing', loc: ['body', 'metadata', 'frame_index'], msg: 'Input should be a non-negative integer' }],
        })
      }

      const session = await captureMock.getSession(sessionId)
      if (me.role === 'operator' && session.created_by_user_id !== me.id) {
        fail(403, 'forbidden', 'This action is not permitted.')
      }

      const isReplay = session.capture_source === 'dataset_replay'
      if (isReplay) {
        if (!input.manifest || !input.manifestSha256) {
          fail(422, 'validation_error', 'dataset_replay sessions require both manifest and source_manifest_sha256.')
        }
      } else if (input.manifest || input.manifestSha256) {
        fail(422, 'validation_error', 'manifest and source_manifest_sha256 are only allowed for dataset_replay sessions.')
      }

      if (!input.nir && input.nirSha256 !== undefined) {
        fail(422, 'validation_error', 'nir_sha256 must not be provided when nir file part is omitted.')
      }

      const rgbBytes = new Uint8Array(await input.rgb.arrayBuffer())
      const rgbSha256 = await sha256Hex(rgbBytes)
      if (input.rgbSha256 !== undefined) {
        if (!HEX64_RE.test(input.rgbSha256)) fail(422, 'validation_error', 'rgb_sha256 must be 64 lowercase hex characters.')
        if (input.rgbSha256 !== rgbSha256) fail(422, 'asset_hash_mismatch', 'Asset content digest does not match expected sha256.')
      }

      let nirBytes: Uint8Array | null = null
      let nirSha256: string | null = null
      if (input.nir) {
        nirBytes = new Uint8Array(await input.nir.arrayBuffer())
        nirSha256 = await sha256Hex(nirBytes)
        if (input.nirSha256 !== undefined) {
          if (!HEX64_RE.test(input.nirSha256)) fail(422, 'validation_error', 'nir_sha256 must be 64 lowercase hex characters.')
          if (input.nirSha256 !== nirSha256) fail(422, 'asset_hash_mismatch', 'Asset content digest does not match expected sha256.')
        }
      }

      let manifestSha256: string | null = null
      if (input.manifest) {
        const mBytes = new Uint8Array(await input.manifest.arrayBuffer())
        if (mBytes.byteLength === 0) fail(422, 'validation_error', 'Manifest content must not be empty.')
        manifestSha256 = await sha256Hex(mBytes)
        if (!input.manifestSha256 || !HEX64_RE.test(input.manifestSha256) || manifestSha256 !== input.manifestSha256) {
          fail(422, 'validation_error', 'Manifest content digest does not match source_manifest_sha256.')
        }
      }

      // Existing slot check (matches pair_ingest.py _resolve_existing: 403 for other user, 409 for different bytes, 200 for identical retry).
      const slotKey = `${sessionId}:${input.frameIndex}`
      const existing = bySlot.get(slotKey)
      if (existing) {
        if (existing.ingestedByUserId !== me.id) fail(403, 'forbidden', 'This action is not permitted.')
        if (existing.pair.rgb_sha256 !== rgbSha256 || existing.pair.nir_sha256 !== nirSha256 || existing.pair.source_manifest_sha256 !== manifestSha256) {
          fail(409, 'immutable_record', 'This image pair slot is immutable.')
        }
        return structuredClone(existing.pair)
      }

      const rgbProbe = probeImageBytes(rgbBytes, 'rgb', isReplay)
      const nirProbe = nirBytes ? probeImageBytes(nirBytes, 'nir', isReplay) : null

      if (nirProbe && (nirProbe.width !== rgbProbe.width || nirProbe.height !== rgbProbe.height)) {
        fail(422, 'pair_dimension_mismatch', 'RGB and NIR image dimensions must match.', {
          rgb_dimensions: [rgbProbe.width, rgbProbe.height],
          nir_dimensions: [nirProbe.width, nirProbe.height],
        })
      }

      if (nirSha256 !== null && nirSha256 === rgbSha256) {
        fail(422, 'validation_error', 'RGB and NIR originals must have distinct content digests.')
      }

      const pair: ImagePair = {
        image_pair_id: newId(),
        session_id: sessionId,
        frame_index: input.frameIndex,
        rgb_sha256: rgbSha256,
        nir_sha256: nirSha256,
        width_px: rgbProbe.width,
        height_px: rgbProbe.height,
        pairing_method: 'manual_pairing',
        captured_at: null,
        source_manifest_sha256: manifestSha256,
        qc_status: 'flagged',
        qc_report: { qc_engine: 'fixture', genuine: false, causes: ['qc_not_evaluated'] },
        ingested_via: 'api_upload',
        created_at: new Date().toISOString(),
      }
      const entry: StoredMockPair = { pair, ingestedByUserId: me.id, sampleId: session.sample_id }
      byId.set(pair.image_pair_id, entry)
      bySlot.set(slotKey, entry)
      return structuredClone(pair)
    },
  }
})()
