import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import goldenFixture from './__fixtures__/kernel-v1-golden-provisional.json'
import { useSession } from '@/auth/session'
import { mock as captureMock } from './capture'
import { getScan } from './index'
import { mock as pairsMock, REPLAY_MANIFEST_CONTENT } from './pairs'
import type { ImagePair, KernelRecord, RunFailureCode, RunManifest, RunStatus, RunSummary, RunSweep, SampleSummaryResponse } from './runs'
import { isIdempotencyKeyReuse, mock as runsMock, runErrorMessage } from './runs'
import { sha256Hex } from '@/lib/sha256'

vi.mock('./util', async (importOriginal) => ({ ...(await importOriginal<typeof import('./util')>()), mockLatency: () => Promise.resolve() }))

const golden = goldenFixture.record as unknown as KernelRecord

const RUN_ID = '6f1c2a9e-0000-4000-8000-000000000001'
const PAIR_ID = '6f1c2a9e-0000-4000-8000-000000000004'
const SESSION_ID = '6f1c2a9e-0000-4000-8000-000000000003'
const SAMPLE_ID = '6f1c2a9e-0000-4000-8000-000000000002'
const CULTIVAR_ID = '6f1c2a9e-0000-4000-8000-000000000009'
const DEVICE_ID = '6f1c2a9e-0000-4000-8000-000000000010'
const RGB_SHA = '1'.repeat(64)
const NIR_SHA = '2'.repeat(64)

const baseRun = (over: Partial<RunStatus> = {}): RunStatus => ({
  run_id: RUN_ID,
  job_id: '6f1c2a9e-0000-4000-8000-000000000007',
  origin: 'server_worker',
  inference_location: 'host_api',
  image_pair_id: PAIR_ID,
  sample_id: SAMPLE_ID,
  session_id: SESSION_ID,
  cultivar: { cultivar_id: CULTIVAR_ID, nsic_code: 'NSIC Rc 222', common_name: 'Tubigan 18', grain_type: 'long' },
  model_arm: 'D_4ch_early_fusion',
  status: 'succeeded',
  created_at: '2026-12-12T08:00:00.000000Z',
  finished_at: '2026-12-12T08:00:04.000000Z',
  sealed: true,
  failure_code: null,
  ...over,
})

const baseSummary = (over: Partial<RunSummary> = {}): RunSummary => ({
  run_id: RUN_ID,
  sample_id: SAMPLE_ID,
  session_id: SESSION_ID,
  image_pair_id: PAIR_ID,
  model_arm: 'D_4ch_early_fusion',
  quantification_paradigm: 'paradigm_1_end_to_end',
  created_at: '2026-12-12T08:00:00.000000Z',
  detected_count: 100,
  eligible_kernel_count: 98,
  eligible_valid_kernel_count: 96,
  excluded_kernel_count: 2,
  invalid_kernel_count: 2,
  chalky_kernel_count: 12,
  count_chalky_pct: 12.5,
  mean_r_chalk: 0.241,
  area_weighted_chalky_pct: 11.8,
  comparable_scale_verified: true,
  official_gravimetric_chalky_pct: null,
  ...over,
})

const baseManifest = (over: Partial<RunManifest> = {}): RunManifest => ({
  run_id: RUN_ID,
  manifest: {
    cultivar_code: 'NSIC Rc 222',
    quantification_paradigm: 'paradigm_2_modular_nir',
    model_arm: 'D_4ch_early_fusion',
    model_version: 'syn-0.1.0',
  },
  inference_location: 'host_api',
  config_sha256: 'a'.repeat(64),
  artifact_sha256: 'b'.repeat(64),
  assets: {
    rgb: `/v1/runs/${RUN_ID}/assets/${RGB_SHA}`,
    nir: `/v1/runs/${RUN_ID}/assets/${NIR_SHA}`,
  },
  ...over,
})

const basePair = (over: Partial<ImagePair> = {}): ImagePair => ({
  image_pair_id: PAIR_ID,
  session_id: SESSION_ID,
  frame_index: 0,
  rgb_sha256: RGB_SHA,
  nir_sha256: NIR_SHA,
  width_px: 64,
  height_px: 64,
  pairing_method: 'sequential_capture',
  captured_at: '2026-12-12T07:59:50.000000Z',
  source_manifest_sha256: null,
  qc_status: 'flagged',
  qc_report: { qc_engine: 'fixture', genuine: false, causes: ['qc_not_evaluated'] },
  ingested_via: 'api_upload',
  created_at: '2026-12-12T07:59:55.000000Z',
  ...over,
})

const baseSession = (over: Record<string, unknown> = {}) => ({
  session_id: SESSION_ID,
  sample_id: SAMPLE_ID,
  device_id: null,
  capture_source: 'dataset_replay',
  started_at: '2026-12-12T07:59:00.000000Z',
  notes: null,
  created_by_user_id: '0d000000-0000-4000-8000-0000000000aa',
  created_by_display_name: 'Maria Santos',
  created_by_device_id: null,
  created_at: '2026-12-12T07:59:00.000000Z',
  ...over,
})

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as { name: string; status: number; code: string; message: string }
  }
  throw new Error('expected the call to fail')
}

describe('live run API and getScan()', () => {
  let api: typeof import('./index')
  let runs: typeof import('./runs')
  let calls: { method: string; path: string }[]
  let respond: (path: string) => Response

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    api = await import('./index')
    runs = await import('./runs')
    calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = new URL(url, 'http://x')
        const path = u.pathname + u.search
        calls.push({ method: init?.method ?? 'GET', path })
        return respond(path)
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'req-1' } })

  it('loads a sealed run, follows kernel pagination, and maps all server fields into Scan', async () => {
    const k1: KernelRecord = { ...golden, kernel_index: 1, kernel_id: `${RUN_ID}:k1` }
    const k2: KernelRecord = {
      ...golden,
      kernel_index: 2,
      kernel_id: `${RUN_ID}:k2`,
      chalky_pixels: 0,
      chalky_component_count: 0,
      r_chalk: 0,
      is_chalky_at_050: false,
      is_exact_zero: true,
      exploratory_severity_band: 'trace_or_clear',
      is_borderline_040_060: false,
      bbox_xyxy_px: [20, 30, 26, 32],
    }
    const k3: KernelRecord = {
      ...golden,
      kernel_index: 3,
      kernel_id: `${RUN_ID}:k3`,
      grain_class: 'paddy_admixture',
      is_eligible_for_chalkiness: false,
      measurement_validity: 'excluded_class',
      invalid_reason: 'excluded_class',
      chalky_pixels: null,
      chalky_component_count: null,
      r_chalk: null,
      is_chalky_at_050: null,
      is_exact_zero: null,
      exploratory_severity_band: null,
      is_borderline_040_060: null,
      clipped_chalk_rle: null,
    }

    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun())
      if (path === `/v1/runs/${RUN_ID}/manifest`) return jsonRes(baseManifest())
      if (path === `/v1/runs/${RUN_ID}/kernels?projection=full&limit=100`) return jsonRes({ items: [k1], next_after: 1 })
      if (path === `/v1/runs/${RUN_ID}/kernels?projection=full&limit=100&after=1`) return jsonRes({ items: [k2, k3], next_after: null })
      if (path === `/v1/image-pairs/${PAIR_ID}`) return jsonRes(basePair())
      if (path === `/v1/sessions/${SESSION_ID}`) return jsonRes(baseSession())
      throw new Error(`unexpected path: ${path}`)
    }

    const scan = await api.getScan(RUN_ID)

    expect(calls.every((c) => c.method === 'GET')).toBe(true)
    expect(calls.map((c) => c.path)).toEqual(
      expect.arrayContaining([
        `/v1/runs/${RUN_ID}`,
        `/v1/runs/${RUN_ID}/manifest`,
        `/v1/runs/${RUN_ID}/kernels?projection=full&limit=100`,
        `/v1/runs/${RUN_ID}/kernels?projection=full&limit=100&after=1`,
        `/v1/image-pairs/${PAIR_ID}`,
        `/v1/sessions/${SESSION_ID}`,
      ]),
    )
    expect(calls).toHaveLength(6)

    expect(scan).toMatchObject({
      id: RUN_ID,
      deviceId: api.REPLAY_DEVICE_ID,
      operator: 'Maria Santos',
      cultivar: { cultivar_id: CULTIVAR_ID, nsic_code: 'NSIC Rc 222', common_name: 'Tubigan 18' },
      sampleId: SAMPLE_ID,
      sessionId: SESSION_ID,
      region: '',
      status: 'graded',
      capturedAt: '2026-12-12T07:59:50.000000Z',
      pairs: 1,
      paddyCount: 1,
      foreignCount: 0,
      model: { config: 'D', method: 'two_stage', version: 'syn-0.1.0' },
      processingMs: null,
      registrationPx: 0.62,
    })
    expect(scan.kernels).toHaveLength(3)
    expect(scan.kernels[0]).toMatchObject({ kernel: 1, cls: 'rice', r_chalk: 0.5, x: 10 / 64, y: 20 / 64, w: 5 / 64, h: 2 / 64 })
    expect(scan.kernels[2]).toMatchObject({ kernel: 3, cls: 'paddy', r_chalk: null })
    expect(scan.chalk).toMatchObject({ kernel_count: 2, chalky_count: 1, count_chalky_pct: 50, mean_r_chalk: 0.25 })
    expect(scan.grade).not.toBeNull()
    expect(scan.live).toMatchObject({
      assets: { rgb: `/v1/runs/${RUN_ID}/assets/${RGB_SHA}`, nir: `/v1/runs/${RUN_ID}/assets/${NIR_SHA}` },
      imageSize: { width: 64, height: 64 },
      qcStatus: 'flagged',
      qcReport: { qc_engine: 'fixture', genuine: false, causes: ['qc_not_evaluated'] },
      modelArm: 'D_4ch_early_fusion',
    })
    expect(scan.live!.masks[1]!.grain).toEqual(k1.grain_mask_rle)
    expect(scan.live!.masks[1]!.chalk).toEqual(k1.clipped_chalk_rle)
    expect(scan.live!.masks[3]!.chalk).toBeNull()
  })

  it('uses the session device_id when capture_source is not dataset_replay', async () => {
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun())
      if (path === `/v1/runs/${RUN_ID}/manifest`) return jsonRes(baseManifest())
      if (path.startsWith(`/v1/runs/${RUN_ID}/kernels`)) return jsonRes({ items: [golden], next_after: null })
      if (path === `/v1/image-pairs/${PAIR_ID}`) return jsonRes(basePair())
      if (path === `/v1/sessions/${SESSION_ID}`) return jsonRes(baseSession({ capture_source: 'pi5_conveyor_v2', device_id: DEVICE_ID }))
      throw new Error(`unexpected path: ${path}`)
    }

    const scan = await api.getScan(RUN_ID)
    expect(scan.deviceId).toBe(DEVICE_ID)
  })

  it('keeps cultivar null for a pilot sample and tolerates 403/404 from GET /v1/sessions/{id}', async () => {
    for (const sessionStatus of [403, 404] as const) {
      calls = []
      respond = (path) => {
        if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun({ cultivar: null, model_arm: 'A_rgb' }))
        if (path === `/v1/runs/${RUN_ID}/manifest`) return jsonRes(baseManifest({ manifest: { quantification_paradigm: 'paradigm_1_end_to_end', model_version: '1.0' } }))
        if (path.startsWith(`/v1/runs/${RUN_ID}/kernels`)) return jsonRes({ items: [golden], next_after: null })
        if (path === `/v1/image-pairs/${PAIR_ID}`) return jsonRes(basePair())
        if (path === `/v1/sessions/${SESSION_ID}`) {
          return jsonRes({ error: sessionStatus === 403 ? 'forbidden' : 'not_found', message: 'Denied.', request_id: 'req-s' }, sessionStatus)
        }
        throw new Error(`unexpected path: ${path}`)
      }

      const scan = await api.getScan(RUN_ID)
      expect(scan.cultivar).toBeNull()
      expect(scan.operator).toBe('')
      expect(scan.sampleId).toBe(SAMPLE_ID)
      expect(scan.sessionId).toBe(SESSION_ID)
      expect(scan.model.config).toBe('A')
      expect(scan.status).toBe('graded')
      expect(scan.kernels).toHaveLength(1)
    }

    // Non-403/404 session errors (e.g. 503) still propagate.
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun())
      if (path === `/v1/runs/${RUN_ID}/manifest`) return jsonRes(baseManifest())
      if (path.startsWith(`/v1/runs/${RUN_ID}/kernels`)) return jsonRes({ items: [golden], next_after: null })
      if (path === `/v1/image-pairs/${PAIR_ID}`) return jsonRes(basePair())
      if (path === `/v1/sessions/${SESSION_ID}`) return jsonRes({ error: 'database_unavailable', message: 'Down.', request_id: 'req-503' }, 503)
      throw new Error(`unexpected path: ${path}`)
    }
    expect(await catchErr(api.getScan(RUN_ID))).toMatchObject({ name: 'ApiError', status: 503, code: 'database_unavailable' })
  })

  it.each<[RunStatus['status'], boolean, string]>([
    ['queued', false, 'pending'],
    ['running', false, 'processing'],
    ['succeeded', false, 'processing'],
    ['cancelled', false, 'cancelled'],
  ])('maps unsealed status %s (sealed=%s) to %s without fetching manifest or kernels', async (status, sealed, expected) => {
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun({ status, sealed, finished_at: null, model_arm: null, cultivar: null }))
      throw new Error(`should not fetch ${path} for unsealed run`)
    }

    const scan = await api.getScan(RUN_ID)
    expect(calls).toEqual([{ method: 'GET', path: `/v1/runs/${RUN_ID}` }])
    expect(scan.status).toBe(expected)
    expect(scan.chalk).toBeNull()
    expect(scan.kernels).toEqual([])
    expect(scan.region).toBe('')
    expect(scan.processingMs).toBeNull()
    expect(scan.model.config).toBeNull()
  })

  it('maps a failed run with its failure_code and plain-language explanation', async () => {
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun({ status: 'failed', sealed: false, failure_code: 'registration_failed', model_arm: null }))
      throw new Error(`should not fetch ${path} for failed run`)
    }

    const scan = await api.getScan(RUN_ID)
    expect(calls).toEqual([{ method: 'GET', path: `/v1/runs/${RUN_ID}` }])
    expect(scan.status).toBe('failed')
    expect(scan.chalk).toBeNull()
    expect(scan.model.config).toBeNull()
    expect(scan.failureCode).toBe('registration_failed')
    expect(runs.runFailureMessage(scan.failureCode)).toMatch(/RGB.*NIR|align/i)
  })

  it('leaves model.config null when model_arm is unknown or absent on a sealed run', async () => {
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun({ model_arm: null }))
      if (path === `/v1/runs/${RUN_ID}/manifest`) return jsonRes(baseManifest({ manifest: { quantification_paradigm: 'paradigm_1_end_to_end' } }))
      if (path.startsWith(`/v1/runs/${RUN_ID}/kernels`)) return jsonRes({ items: [], next_after: null })
      if (path === `/v1/image-pairs/${PAIR_ID}`) return jsonRes(basePair())
      if (path === `/v1/sessions/${SESSION_ID}`) return jsonRes(baseSession())
      throw new Error(`unexpected path: ${path}`)
    }

    const scan = await api.getScan(RUN_ID)
    expect(scan.model.config).toBeNull()
  })

  it('maps every model_arm value A–D and returns null for unknown arms', () => {
    expect(runs.mapModelArm('A_rgb')).toBe('A')
    expect(runs.mapModelArm('B_nir')).toBe('B')
    expect(runs.mapModelArm('C_dual_branch')).toBe('C')
    expect(runs.mapModelArm('D_4ch_early_fusion')).toBe('D')
    expect(runs.mapModelArm('unknown_arm')).toBeNull()
    expect(runs.mapModelArm(null)).toBeNull()
  })

  it('provides a plain-language message for every backend failure_code', () => {
    const codes: RunFailureCode[] = [
      'artifact_missing',
      'artifact_checksum_mismatch',
      'artifact_identity_mismatch',
      'artifact_unsupported',
      'artifact_retired',
      'runtime_config_unsupported',
      'runtime_config_hash_mismatch',
      'input_channel_mismatch',
      'registration_failed',
      'calibration_invalid',
      'calibration_reference_unavailable',
      'quantification_unsupported',
      'core_output_invalid',
      'invalid_result',
      'storage_unavailable',
      'input_asset_invalid',
      'lease_expired',
      'mask_too_large',
      'inference_failed',
    ]
    for (const code of codes) {
      const msg = runs.runFailureMessage(code)
      expect(msg.length).toBeGreaterThan(10)
      expect(msg).not.toBe(code)
    }
  })

  it('fetches live threshold sweep and sealed json/csv exports', async () => {
    const sweepPayload: RunSweep = {
      run_id: RUN_ID,
      read_only: true,
      stored_operational_threshold: 0.5,
      eligible_valid_kernel_count: 2,
      points: [
        { threshold: 0.4, chalky_count: 2, count_chalky_pct: 100 },
        { threshold: 0.5, chalky_count: 1, count_chalky_pct: 50 },
      ],
    }
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}/sweep`) return jsonRes(sweepPayload)
      if (path === `/v1/runs/${RUN_ID}/export.json`) return new Response('{"kernels":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (path === `/v1/runs/${RUN_ID}/export.csv`) return new Response('kernel_id\nk1\n', { status: 200, headers: { 'Content-Type': 'text/csv' } })
      throw new Error(`unexpected path: ${path}`)
    }

    const sweep = await runs.getRunSweep(RUN_ID)
    expect(sweep).toEqual(sweepPayload)

    const jsonBlob = await runs.getRunExport(RUN_ID, 'json')
    expect(await jsonBlob.text()).toBe('{"kernels":[]}')

    const csvBlob = await runs.getRunExport(RUN_ID, 'csv')
    expect(await csvBlob.text()).toBe('kernel_id\nk1\n')

    expect(calls).toEqual([
      { method: 'GET', path: `/v1/runs/${RUN_ID}/sweep` },
      { method: 'GET', path: `/v1/runs/${RUN_ID}/export.json` },
      { method: 'GET', path: `/v1/runs/${RUN_ID}/export.csv` },
    ])
  })

  it('surfaces backend 404 as ApiError', async () => {
    respond = () => jsonRes({ error: 'not_found', message: 'Run result is unavailable.', request_id: 'req-404' }, 404)
    const err = await catchErr(api.getScan(RUN_ID))
    expect(calls).toEqual([{ method: 'GET', path: `/v1/runs/${RUN_ID}` }])
    expect(err).toMatchObject({ name: 'ApiError', status: 404, code: 'not_found' })
  })

  it('builds exact GET /v1/runs query strings for every filter with local-midnight bounds and exclusive to', async () => {
    respond = () => jsonRes({ items: [], next_after: null })

    const fromIso = runs.localDayStartIso('2026-12-10')
    const toIso = runs.localNextDayStartIso('2026-12-13')
    expect(fromIso).toBe(new Date(2026, 11, 10, 0, 0, 0, 0).toISOString())
    expect(toIso).toBe(new Date(2026, 11, 14, 0, 0, 0, 0).toISOString())
    expect(runs.localNextDayStartIso('2026-12-31')).toBe(new Date(2027, 0, 1, 0, 0, 0, 0).toISOString())
    // Never date-only strings.
    expect(fromIso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    expect(toIso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

    await runs.listRuns({
      image_pair_id: PAIR_ID,
      sample_id: SAMPLE_ID,
      session_id: SESSION_ID,
      cultivar_id: CULTIVAR_ID,
      device_id: DEVICE_ID,
      from: fromIso,
      to: toIso,
      status: 'cancelled',
      after: '2026-12-12T08:00:00Z|abc',
      limit: 25,
    })

    const expectedQs = new URLSearchParams({
      image_pair_id: PAIR_ID,
      sample_id: SAMPLE_ID,
      session_id: SESSION_ID,
      cultivar_id: CULTIVAR_ID,
      device_id: DEVICE_ID,
      from: fromIso!,
      to: toIso!,
      status: 'cancelled',
      after: '2026-12-12T08:00:00Z|abc',
      limit: '25',
    }).toString()
    expect(calls).toEqual([{ method: 'GET', path: `/v1/runs?${expectedQs}` }])

    calls = []
    const opts = runs.liveRunsQueryOptions({
      deviceId: DEVICE_ID,
      cultivarId: CULTIVAR_ID,
      status: 'succeeded',
      from: '2026-12-10',
      to: '2026-12-13',
      sampleId: SAMPLE_ID,
      sessionId: SESSION_ID,
    })
    await opts.queryFn({ pageParam: null })
    const expectedFromOpts = new URLSearchParams({
      sample_id: SAMPLE_ID,
      session_id: SESSION_ID,
      cultivar_id: CULTIVAR_ID,
      device_id: DEVICE_ID,
      from: fromIso!,
      to: toIso!,
      status: 'succeeded',
      limit: '25',
    }).toString()
    expect(calls).toEqual([{ method: 'GET', path: `/v1/runs?${expectedFromOpts}` }])
  })

  it('resets after cursor whenever any filter changes in liveRunsQueryOptions', async () => {
    respond = (path) => {
      if (path.includes('after=cur-1')) return jsonRes({ items: [baseRun({ run_id: 'r2' })], next_after: null })
      return jsonRes({ items: [baseRun({ run_id: 'r1' })], next_after: 'cur-1' })
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const filterA = runs.liveRunsQueryOptions({ status: 'succeeded' })
    const page1 = await qc.fetchInfiniteQuery(filterA)
    expect(page1.pages).toHaveLength(1)
    expect(filterA.getNextPageParam(page1.pages[0]!)).toBe('cur-1')
    // Fetch second page with cursor `cur-1`.
    await filterA.queryFn({ pageParam: 'cur-1' })
    expect(calls.map((c) => c.path)).toEqual(['/v1/runs?status=succeeded&limit=25', '/v1/runs?status=succeeded&after=cur-1&limit=25'])

    // Changing any filter yields a new query key and starts without `after`.
    calls = []
    const filterB = runs.liveRunsQueryOptions({ status: 'failed' })
    expect(filterB.queryKey).not.toEqual(filterA.queryKey)
    await qc.fetchInfiniteQuery(filterB)
    expect(calls).toEqual([{ method: 'GET', path: '/v1/runs?status=failed&limit=25' }])

    calls = []
    const filterC = runs.liveRunsQueryOptions({ status: 'failed', sampleId: SAMPLE_ID })
    expect(filterC.queryKey).not.toEqual(filterB.queryKey)
    await qc.fetchInfiniteQuery(filterC)
    expect(calls).toEqual([{ method: 'GET', path: `/v1/runs?sample_id=${SAMPLE_ID}&status=failed&limit=25` }])
  })

  it('only marks sealed succeeded runs eligible for /summary and limits live getResultsSummary accordingly', async () => {
    expect(runs.isRunSummaryEligible({ status: 'queued', sealed: false })).toBe(false)
    expect(runs.isRunSummaryEligible({ status: 'running', sealed: false })).toBe(false)
    expect(runs.isRunSummaryEligible({ status: 'failed', sealed: false })).toBe(false)
    expect(runs.isRunSummaryEligible({ status: 'cancelled', sealed: false })).toBe(false)
    expect(runs.isRunSummaryEligible({ status: 'succeeded', sealed: false })).toBe(false)
    expect(runs.isRunSummaryEligible({ status: 'succeeded', sealed: true })).toBe(true)

    const queuedRun = baseRun({ run_id: 'r-queued', status: 'queued', sealed: false })
    const failedRun = baseRun({ run_id: 'r-failed', status: 'failed', sealed: false, failure_code: 'inference_failed' })
    const unsealedRun = baseRun({ run_id: 'r-unsealed', status: 'succeeded', sealed: false })
    const sealedRun = baseRun({ run_id: 'r-sealed', status: 'succeeded', sealed: true })
    const olderSealedRun = baseRun({ run_id: 'r-older', status: 'succeeded', sealed: true })

    const todayFrom = runs.localTodayStartIso()
    respond = (path) => {
      if (path === `/v1/runs?from=${encodeURIComponent(todayFrom)}&limit=100`) {
        return jsonRes({ items: [queuedRun, failedRun, unsealedRun, sealedRun, olderSealedRun], next_after: 'cur-100' })
      }
      if (path === '/v1/devices') {
        return jsonRes([
          { id: 'd1', display_name: 'Pi 1', hardware_profile: 'pi5', hal_mode: 'pi5_conveyor', status: 'active', last_seen_at: new Date().toISOString(), retired_at: null },
          { id: 'd2', display_name: 'Pi 2', hardware_profile: 'pi5', hal_mode: 'legacy_pi', status: 'active', last_seen_at: null, retired_at: null },
          { id: 'd3', display_name: 'Pi 3', hardware_profile: 'pi5', hal_mode: 'replay', status: 'retired', last_seen_at: null, retired_at: '2026-12-01T00:00:00Z' },
        ])
      }
      if (path === '/v1/runs/r-sealed/summary') return jsonRes(baseSummary({ run_id: 'r-sealed', count_chalky_pct: 14.2, mean_r_chalk: 0.312 }))
      throw new Error(`unexpected path: ${path}`)
    }

    const summary = await api.getResultsSummary('all')
    expect(summary).toEqual({
      mode: 'live',
      runsToday: 5,
      runsTodayHasMore: true,
      online: 1,
      totalDevices: 2,
      retiredDevices: 1,
      latestRun: {
        runId: 'r-sealed',
        createdAt: sealedRun.created_at,
        cultivar: sealedRun.cultivar,
        modelArm: 'D_4ch_early_fusion',
        countChalkyPct: 14.2,
        meanRChalk: 0.312,
        chalkyKernelCount: 12,
        eligibleValidKernelCount: 96,
      },
    })
    // Summary was NEVER requested for queued, failed, unsealed, or older runs.
    expect(calls.filter((c) => c.path.endsWith('/summary'))).toEqual([{ method: 'GET', path: '/v1/runs/r-sealed/summary' }])

    // When today has no sealed runs, falls back to GET /v1/runs?status=succeeded&limit=25.
    calls = []
    respond = (path) => {
      if (path === `/v1/runs?from=${encodeURIComponent(todayFrom)}&limit=100`) return jsonRes({ items: [queuedRun], next_after: null })
      if (path === '/v1/devices') return jsonRes([])
      if (path === '/v1/runs?status=succeeded&limit=25') return jsonRes({ items: [olderSealedRun], next_after: null })
      if (path === '/v1/runs/r-older/summary')
        return jsonRes(baseSummary({ run_id: 'r-older', count_chalky_pct: null, mean_r_chalk: null, chalky_kernel_count: null, eligible_valid_kernel_count: 0 }))
      throw new Error(`unexpected path: ${path}`)
    }
    const fallback = await api.getResultsSummary('all')
    expect(fallback).toMatchObject({
      mode: 'live',
      runsToday: 1,
      runsTodayHasMore: false,
      latestRun: { runId: 'r-older', countChalkyPct: null, meanRChalk: null, eligibleValidKernelCount: 0 },
    })
    expect(calls.filter((c) => c.path.endsWith('/summary'))).toEqual([{ method: 'GET', path: '/v1/runs/r-older/summary' }])
  })

  it('caps concurrent getRunSummary requests at MAX_RUN_SUMMARY_CONCURRENCY (6)', async () => {
    let inFlight = 0
    let peak = 0
    const resolvers: (() => void)[] = []

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = new URL(url, 'http://x')
        inFlight += 1
        peak = Math.max(peak, inFlight)
        await new Promise<void>((resolve) => {
          resolvers.push(() => {
            inFlight -= 1
            resolve()
          })
        })
        const id = u.pathname.split('/')[3]!
        return jsonRes(baseSummary({ run_id: id }))
      }),
    )

    const ids = Array.from({ length: 10 }, (_, i) => `run-${i}`)
    const promises = ids.map((id) => runs.getRunSummary(id))

    // Wait a tick for the initial batch to start.
    await Promise.resolve()
    await Promise.resolve()
    expect(inFlight).toBe(runs.MAX_RUN_SUMMARY_CONCURRENCY)
    expect(peak).toBe(runs.MAX_RUN_SUMMARY_CONCURRENCY)

    // Drain every pending fetch until all 10 complete.
    while (resolvers.length > 0) {
      resolvers.shift()!()
      await Promise.resolve()
      await Promise.resolve()
    }

    const out = await Promise.all(promises)
    expect(out.map((s) => s.run_id)).toEqual(ids)
    expect(peak).toBe(6)
    expect(inFlight).toBe(0)
  })

  it('requests GET /v1/samples/{sample_id}/summary with optional filters', async () => {
    const payload: SampleSummaryResponse = {
      sample_id: SAMPLE_ID,
      latest_run_summary: baseSummary(),
      items: [baseSummary()],
      next_after: null,
    }
    respond = () => jsonRes(payload)

    expect(await runs.getSampleSummary(SAMPLE_ID)).toEqual(payload)
    await runs.getSampleSummary(SAMPLE_ID, { model_arm: 'D_4ch_early_fusion', run_id: RUN_ID, after: 'cur-2', limit: 25 })

    expect(calls).toEqual([
      { method: 'GET', path: `/v1/samples/${SAMPLE_ID}/summary` },
      { method: 'GET', path: `/v1/samples/${SAMPLE_ID}/summary?model_arm=D_4ch_early_fusion&run_id=${RUN_ID}&after=cur-2&limit=25` },
    ])
  })
})

describe('live enqueueRun()', () => {
  const ARTIFACT_ID = '0f000000-0000-4000-8000-0000000000a1'
  let runs: typeof import('./runs')
  let calls: { method: string; path: string; body: unknown }[]
  let respond: () => Response

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubEnv('VITE_MODEL_ARTIFACT_ID', ARTIFACT_ID)
    runs = await import('./runs')
    calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ method: init.method ?? 'GET', path: new URL(url, 'http://x').pathname, body: init.body ? JSON.parse(init.body as string) : null })
        return respond()
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  const accepted = () => new Response(JSON.stringify({ job_id: 'job-1', run_id: RUN_ID, status: 'queued' }), { status: 202 })
  const envelope = (status: number, error: string, message: string) => new Response(JSON.stringify({ error, message, request_id: 'req-1' }), { status })

  it('posts exactly the contract body for a paradigm 1 run', async () => {
    respond = accepted
    const res = await runs.enqueueRun(PAIR_ID, 'gv-key-1')
    expect(res).toEqual({ job_id: 'job-1', run_id: RUN_ID, status: 'queued' })
    expect(calls).toEqual([
      {
        method: 'POST',
        path: '/v1/runs',
        body: { idempotency_key: 'gv-key-1', image_pair_id: PAIR_ID, model_artifact_id: ARTIFACT_ID, quantification_paradigm: 'paradigm_1_end_to_end', runtime_config: {} },
      },
    ])
  })

  it('sends the same idempotency key on a retry', async () => {
    respond = () => envelope(503, 'service_unavailable', 'Model file unavailable.')
    const e = await catchErr(runs.enqueueRun(PAIR_ID, 'gv-key-2'))
    expect(e).toMatchObject({ name: 'ApiError', status: 503 })
    respond = accepted
    await runs.enqueueRun(PAIR_ID, 'gv-key-2')
    expect(calls.map((c) => (c.body as { idempotency_key: string }).idempotency_key)).toEqual(['gv-key-2', 'gv-key-2'])
  })

  it('explains 409 idempotency_key_reuse and 503 model file unavailable', async () => {
    respond = () => envelope(409, 'idempotency_key_reuse', 'Idempotency key was used for another request.')
    const reuse = await catchErr(runs.enqueueRun(PAIR_ID, 'gv-key-3'))
    expect(reuse).toMatchObject({ name: 'ApiError', status: 409, code: 'idempotency_key_reuse' })
    expect(runs.runErrorMessage(reuse)).toMatch(/already used for a different image pair/)
    expect(runs.isIdempotencyKeyReuse(reuse)).toBe(true)

    respond = () => envelope(503, 'service_unavailable', 'Model file unavailable.')
    const down = await catchErr(runs.enqueueRun(PAIR_ID, 'gv-key-4'))
    expect(runs.runErrorMessage(down)).toMatch(/model file or grading worker service is currently unavailable/)
    expect(runs.isIdempotencyKeyReuse(down)).toBe(false)
    expect(runs.isIdempotencyKeyReuse(new Error('boom'))).toBe(false)
  })

  it('sends nothing and returns a setup error when VITE_MODEL_ARTIFACT_ID is missing', async () => {
    vi.stubEnv('VITE_MODEL_ARTIFACT_ID', '')
    respond = accepted
    expect(runs.isModelArtifactConfigured()).toBe(false)
    const e = await catchErr(runs.enqueueRun(PAIR_ID, 'gv-key-5'))
    expect(e).toMatchObject({ name: 'ApiError', code: 'model_artifact_not_configured' })
    expect(runs.runErrorMessage(e)).toMatch(/Set VITE_MODEL_ARTIFACT_ID/)
    expect(calls).toEqual([])
  })

  it('rejects an invalid idempotency key before sending', async () => {
    respond = accepted
    expect(await catchErr(runs.enqueueRun(PAIR_ID, 'has spaces'))).toMatchObject({ status: 422, code: 'invalid_job_request' })
    expect(calls).toEqual([])
  })
})

describe('live pollRun()', () => {
  let runs: typeof import('./runs')
  let polls: number
  let sequence: Partial<RunStatus>[]

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    runs = await import('./runs')
    polls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const over = sequence[Math.min(polls, sequence.length - 1)]!
        polls += 1
        return new Response(JSON.stringify(baseRun(over)), { status: 200 })
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('polls until the run has succeeded and is sealed', async () => {
    sequence = [
      { status: 'queued', sealed: false, finished_at: null },
      { status: 'running', sealed: false, finished_at: null },
      { status: 'succeeded', sealed: false },
      { status: 'succeeded', sealed: true },
    ]
    const seen: string[] = []
    const run = await runs.pollRun(RUN_ID, { intervalMs: 0, onUpdate: (r) => seen.push(`${r.status}:${r.sealed}`) })
    expect(run).toMatchObject({ status: 'succeeded', sealed: true })
    expect(seen).toEqual(['queued:false', 'running:false', 'succeeded:false', 'succeeded:true'])
    expect(polls).toBe(4)
  })

  it('stops on a failed run', async () => {
    sequence = [
      { status: 'running', sealed: false, finished_at: null },
      { status: 'failed', sealed: false, failure_code: 'inference_failed' },
    ]
    const run = await runs.pollRun(RUN_ID, { intervalMs: 0 })
    expect(run).toMatchObject({ status: 'failed', failure_code: 'inference_failed' })
    expect(polls).toBe(2)
  })

  it('stops polling when the signal aborts', async () => {
    sequence = [{ status: 'queued', sealed: false, finished_at: null }]
    const ctrl = new AbortController()
    const p = runs.pollRun(RUN_ID, { intervalMs: 60_000, signal: ctrl.signal, onUpdate: () => ctrl.abort() })
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    expect(polls).toBe(1)

    const pre = new AbortController()
    pre.abort()
    await expect(runs.pollRun(RUN_ID, { signal: pre.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(polls).toBe(1)
  })
})

describe('mock run store', () => {
  const ME = '11111111-1111-4111-8111-111111111111'
  let pairId: string
  let n = 0

  beforeEach(async () => {
    runsMock.reset()
    pairsMock.reset()
    captureMock.reset()
    useSession.getState().set({ status: 'active', user: { id: ME, displayName: 'Qa Tester', email: 'qa.tester@example.com', role: 'operator' } })
    n += 1
    const id = (k: number) => `66666666-6666-4666-8666-${String(n * 10 + k).padStart(12, '0')}`
    const sample = await captureMock.createSample({ sample_id: id(1), sample_code: `RUN-${n}`, is_pilot: true })
    const session = await captureMock.createSession({ session_id: id(2), sample_id: sample.sample_id, capture_source: 'dataset_replay', started_at: '2026-12-13T08:00:00.000Z' })
    const png = new Uint8Array(26)
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 64, 0, 0, 0, 48, 8, 2])
    const manifestBytes = new TextEncoder().encode(REPLAY_MANIFEST_CONTENT)
    const pair = await pairsMock.uploadPair(session.session_id, {
      rgb: new Blob([png]),
      frameIndex: 0,
      manifest: new Blob([manifestBytes]),
      manifestSha256: await sha256Hex(manifestBytes),
    })
    pairId = pair.image_pair_id
  })

  afterEach(() => runsMock.reset())

  it('moves queued → running → succeeded and publishes a scan that getScan(run_id) opens', async () => {
    const { run_id, status } = await runsMock.enqueueRun(pairId, 'gv-demo-1')
    expect(status).toBe('queued')
    expect(await runsMock.getRun(run_id)).toMatchObject({ status: 'queued', sealed: false })
    expect(await runsMock.getRun(run_id)).toMatchObject({ status: 'running', sealed: false })
    const done = await runsMock.getRun(run_id)
    expect(done).toMatchObject({ status: 'succeeded', sealed: true, failure_code: null, image_pair_id: pairId })
    expect(done.finished_at).not.toBeNull()

    const scan = await getScan(run_id)
    expect(scan).toMatchObject({ id: run_id, status: 'graded', pairs: 1, operator: 'Qa Tester', model: { config: 'A', method: 'end_to_end' } })
    expect(scan.chalk).not.toBeNull()
  })

  it('replays the same job for the same key and refuses the key for another pair', async () => {
    const first = await runsMock.enqueueRun(pairId, 'gv-demo-2')
    const again = await runsMock.enqueueRun(pairId, 'gv-demo-2')
    expect(again.run_id).toBe(first.run_id)
    expect(again.job_id).toBe(first.job_id)

    const e = await catchErr(runsMock.enqueueRun('77777777-7777-4777-8777-777777777777', 'gv-demo-2'))
    expect(e).toMatchObject({ status: 409, code: 'idempotency_key_reuse' })
    expect(runErrorMessage(e)).toMatch(/already used/)
    expect(isIdempotencyKeyReuse(e)).toBe(true)
  })

  it('can finish a run as failed with its failure code', async () => {
    runsMock.setNextFailure('inference_failed')
    const { run_id } = await runsMock.enqueueRun(pairId, 'gv-demo-3')
    await runsMock.getRun(run_id)
    await runsMock.getRun(run_id)
    expect(await runsMock.getRun(run_id)).toMatchObject({ status: 'failed', sealed: false, failure_code: 'inference_failed' })
    expect(await catchErr(getScan(run_id))).toMatchObject({ status: 404 })
  })

  it('refuses unknown pairs and other operators', async () => {
    expect(await catchErr(runsMock.enqueueRun('77777777-7777-4777-8777-777777777777', 'gv-demo-4'))).toMatchObject({ status: 422, code: 'invalid_job_request' })
    useSession.getState().set({ status: 'active', user: { id: '88888888-8888-4888-8888-888888888888', displayName: 'Other', email: 'other@example.com', role: 'operator' } })
    expect(await catchErr(runsMock.enqueueRun(pairId, 'gv-demo-5'))).toMatchObject({ status: 403, code: 'forbidden' })
  })
})
