import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import goldenFixture from './__fixtures__/kernel-v1-golden-provisional.json'
import type { ImagePair, KernelRecord, RunFailureCode, RunManifest, RunStatus, RunSweep } from './runs'

const golden = goldenFixture.record as unknown as KernelRecord

const RUN_ID = '6f1c2a9e-0000-4000-8000-000000000001'
const PAIR_ID = '6f1c2a9e-0000-4000-8000-000000000004'
const SESSION_ID = '6f1c2a9e-0000-4000-8000-000000000003'
const SAMPLE_ID = '6f1c2a9e-0000-4000-8000-000000000002'
const DEVICE_ID = '6f1c2a9e-0000-4000-8000-000000000010'
const RGB_SHA = '1'.repeat(64)
const NIR_SHA = '2'.repeat(64)

const baseRun = (over: Partial<RunStatus> = {}): RunStatus => ({
  run_id: RUN_ID,
  job_id: '6f1c2a9e-0000-4000-8000-000000000007',
  origin: 'server_worker',
  inference_location: 'host_api',
  image_pair_id: PAIR_ID,
  status: 'succeeded',
  created_at: '2026-12-12T08:00:00.000000Z',
  finished_at: '2026-12-12T08:00:04.000000Z',
  sealed: true,
  failure_code: null,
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
      cultivar: { cultivar_id: '', nsic_code: 'NSIC Rc 222', common_name: null },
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

  it.each<[RunStatus['status'], boolean, string]>([
    ['queued', false, 'pending'],
    ['running', false, 'processing'],
    ['succeeded', false, 'processing'],
  ])('maps unsealed status %s (sealed=%s) to %s without fetching manifest or kernels', async (status, sealed, expected) => {
    respond = (path) => {
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun({ status, sealed, finished_at: null }))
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
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun({ status: 'failed', sealed: false, failure_code: 'registration_failed' }))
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
      if (path === `/v1/runs/${RUN_ID}`) return jsonRes(baseRun())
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
})
