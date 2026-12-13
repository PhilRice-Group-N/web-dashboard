import { afterEach, describe, expect, it, vi } from 'vitest'
import { getApiScan } from './runs'

describe('getApiScan (/v1/runs adapter)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('hydrates summary, valid/excluded counts, kernels, and provenance strictly from the API', async () => {
    const runId = 'b75453d2-8bb9-4ce6-8c9a-558a113ab5cf'
    const pairId = '95524590-aa71-4264-9af3-dfe61c4f9519'
    const modelId = 'ebb9cd83-a625-41a2-a0f0-e3af4682f5e5'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith(`/v1/runs/${runId}`)) {
        return new Response(
          JSON.stringify({
            run_id: runId,
            job_id: 'a91dcc14-a19e-4ca8-9e22-e7cd076ee2dc',
            origin: 'server_worker',
            inference_location: 'hybrid_host_api',
            image_pair_id: pairId,
            status: 'succeeded',
            created_at: '2026-12-13T14:48:39.000Z',
            finished_at: '2026-12-13T14:49:02.000Z',
            sealed: true,
            failure_code: null,
          }),
          { status: 200 },
        )
      }
      if (url.endsWith(`/v1/runs/${runId}/manifest`)) {
        return new Response(
          JSON.stringify({
            run_id: runId,
            inference_location: 'hybrid_host_api',
            config_sha256: '44'.repeat(32),
            artifact_sha256: '20'.repeat(32),
            assets: { rgb: `/v1/runs/${runId}/assets/${'aa'.repeat(32)}` },
            manifest: {
              model_artifact_id: modelId,
              quantification_paradigm: 'paradigm_1_end_to_end',
              grainvision_core_version: '0.1.0',
              onnxruntime_version: '1.32.0',
              rgb_sha256: 'aa'.repeat(32),
              nir_sha256: 'bb'.repeat(32),
            },
          }),
          { status: 200 },
        )
      }
      if (url.endsWith(`/v1/runs/${runId}/sweep`)) {
        return new Response(
          JSON.stringify({
            run_id: runId,
            read_only: true,
            stored_operational_threshold: 0.5,
            eligible_valid_kernel_count: 47,
            points: [{ threshold: 0.5, chalky_count: 2, count_chalky_pct: 4.2553 }],
            summary: {
              detected_count: 48,
              eligible_kernel_count: 47,
              eligible_valid_kernel_count: 47,
              excluded_kernel_count: 1,
              invalid_kernel_count: 0,
              unmatched_kernel_count: 0,
              chalky_kernel_count: 2,
              count_chalky_pct: 4.2553,
              mean_r_chalk: 0.036193,
              area_weighted_chalky_pct: 3.528,
              comparable_scale_verified: true,
              official_gravimetric_chalky_pct: null,
            },
          }),
          { status: 200 },
        )
      }
      if (url.includes(`/v1/runs/${runId}/kernels`)) {
        return new Response(
          JSON.stringify({
            items: [
              {
                kernel_id: `${runId}:k1`,
                kernel_index: 1,
                grain_class: 'milled_grain',
                is_eligible_for_chalkiness: true,
                measurement_validity: 'valid',
                invalid_reason: null,
                grain_pixels: 11237,
                chalky_pixels: 0,
                r_chalk: 0.0,
                is_chalky_at_050: false,
                is_borderline_040_060: false,
                exploratory_severity_band: 'trace_or_clear',
                confidence_grain: 0.8011,
                bbox_xyxy_px: [100, 100, 200, 200],
                grain_mask_rle: { size: [2592, 4608], counts: 'abc' },
                model_family: 'yolo26n-seg',
                model_arm: 'D_4ch_early_fusion',
                model_version: '0.2.0-demo',
                registration_status: 'converged',
                ecc_correlation: 0.9057,
              },
            ],
            next_after: null,
          }),
          { status: 200 },
        )
      }
      return new Response('not found', { status: 404 })
    })

    const scan = await getApiScan(runId)
    expect(scan.status).toBe('graded')
    expect(scan.chalk?.count_chalky_pct).toBe(4.2553)
    expect(scan.chalk?.mean_r_chalk).toBe(0.036193)
    expect(scan.apiSummary?.eligible_valid_kernel_count).toBe(47)
    expect(scan.apiSummary?.excluded_kernel_count).toBe(1)
    expect(scan.apiProvenance?.inferenceLocation).toBe('hybrid_host_api')
    expect(scan.apiProvenance?.modelArtifactId).toBe(modelId)
    expect(scan.factors).toBeNull()
    expect(scan.grade).toBeNull()
  })
})
