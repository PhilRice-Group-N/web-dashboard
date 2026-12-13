import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Check, ImageUp, Info, Loader2, Plus, RotateCcw, RotateCw, Trash2, X } from 'lucide-react'
import { getScan } from '@/api'
import { USE_MOCKS } from '@/api/http'
import { newId } from '@/api/util'
import {
  CAPTURE_SOURCE_LABEL,
  NOTE_MAX,
  captureErrorMessage,
  createSample,
  createSession,
  listAllCultivars,
  listSamples,
  type CaptureSession,
  type CaptureSource,
  type Sample,
} from '@/api/capture'
import { pairErrorMessage, uploadPair } from '@/api/pairs'
import { enqueueRun, isIdempotencyKeyReuse, isModelArtifactConfigured, mapRunStatus, newIdempotencyKey, pollRun, runErrorMessage, runFailureMessage } from '@/api/runs'
import { CultivarSelect } from '@/components/CultivarSelect'
import { ChalkPct } from '@/components/grade'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, EmptyState, ErrorState, FieldError, Input, Progress, QueryError, Select, Skeleton, Tabs, Textarea } from '@/components/ui/primitives'
import { cultivarLabel } from '@/lib/cultivar'
import { FACTORS, FACTOR_LABEL, GRADE_LABEL, THRESHOLDS } from '@/lib/grading'
import { cn, fmtDateTime } from '@/lib/utils'

type PairStage = 'idle' | 'uploading' | 'queued' | 'running' | 'done' | 'failed'

interface PairItem {
  key: string
  frameIndex: number
  rgb: File | null
  nir: File | null
  /** Reused on every retry, so a dropped request replays the same job; replaced only after the run itself fails. */
  idempotencyKey: string
  stage: PairStage
  pairId: string | null
  runId: string | null
  error: string | null
  qcUnverified: boolean
}

const makePair = (frameIndex: number): PairItem => ({
  key: newId(),
  frameIndex,
  rgb: null,
  nir: null,
  idempotencyKey: newIdempotencyKey(),
  stage: 'idle',
  pairId: null,
  runId: null,
  error: null,
  qcUnverified: false,
})

const STEPS = ['Sample', 'Capture session', 'Image pairs', 'Result'] as const

const STAGE_META: Record<PairStage, { label: string; tone: 'neutral' | 'blue' | 'gold' | 'green' | 'red' | 'outline' }> = {
  idle: { label: 'Ready', tone: 'outline' },
  uploading: { label: 'Uploading', tone: 'blue' },
  queued: { label: 'Queued', tone: 'gold' },
  running: { label: 'Running', tone: 'blue' },
  done: { label: 'Done', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
}

/** "YYYY-MM-DDTHH:mm" in local time, for a datetime-local input. */
const localNow = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

/**
 * Test Grading follows the api-server's capture and grading steps: register (or pick) a sample, start a
 * `dataset_replay` capture session, upload original RGB (+ optional NIR) files as multipart pairs, enqueue
 * one `paradigm_1_end_to_end` run per pair with a stable idempotency key, and poll until sealed or failed.
 */
export default function TestGradingPage() {
  const qc = useQueryClient()
  const { data: cultivars } = useQuery({ queryKey: ['cultivars'], queryFn: listAllCultivars })
  const cultivarById = useMemo(() => new Map((cultivars ?? []).map((c) => [c.cultivar_id, c])), [cultivars])

  const [sample, setSample] = useState<Sample | null>(null)
  const [session, setSession] = useState<CaptureSession | null>(null)
  const [pairs, setPairs] = useState<PairItem[]>(() => [makePair(0)])

  const controllersRef = useRef<Map<string, AbortController>>(new Map())
  const abortAll = () => {
    for (const c of controllersRef.current.values()) c.abort()
    controllersRef.current.clear()
  }
  useEffect(() => abortAll, [])

  const modelConfigured = isModelArtifactConfigured()
  const sampleCultivar = sample?.cultivar_id ? (cultivarById.get(sample.cultivar_id) ?? null) : null

  const updatePair = (key: string, patch: Partial<PairItem> | ((prev: PairItem) => PairItem)) => {
    setPairs((list) =>
      list.map((item) => {
        if (item.key !== key) return item
        return typeof patch === 'function' ? patch(item) : { ...item, ...patch }
      }),
    )
  }

  const runPair = async (pair: PairItem) => {
    if (!session || !pair.rgb) return
    if (!isModelArtifactConfigured()) {
      updatePair(pair.key, {
        stage: 'failed',
        error: runErrorMessage({ name: 'ApiError', status: 0, code: 'model_artifact_not_configured', message: '', details: {} }),
      })
      return
    }

    controllersRef.current.get(pair.key)?.abort()
    const ctrl = new AbortController()
    controllersRef.current.set(pair.key, ctrl)

    let currentPairId = pair.pairId
    try {
      if (!currentPairId) {
        updatePair(pair.key, { stage: 'uploading', error: null })
        const uploaded = await uploadPair(session.session_id, {
          rgb: pair.rgb,
          nir: pair.nir,
          frameIndex: pair.frameIndex,
        })
        if (ctrl.signal.aborted) return
        currentPairId = uploaded.image_pair_id
        updatePair(pair.key, {
          pairId: currentPairId,
          qcUnverified: uploaded.qc_report?.genuine === false,
          stage: 'queued',
          error: null,
        })
      } else {
        updatePair(pair.key, { stage: 'queued', error: null })
      }

      const enqueued = await enqueueRun(currentPairId, pair.idempotencyKey)
      if (ctrl.signal.aborted) return
      const initialStage: PairStage = enqueued.status === 'running' ? 'running' : 'queued'
      updatePair(pair.key, { runId: enqueued.run_id, stage: initialStage, error: null })

      const finalRun = await pollRun(enqueued.run_id, {
        signal: ctrl.signal,
        onUpdate: (run) => {
          const mapped = mapRunStatus(run)
          const stage: PairStage = mapped === 'pending' ? 'queued' : mapped === 'processing' ? 'running' : mapped === 'graded' ? 'done' : 'failed'
          updatePair(pair.key, {
            runId: run.run_id,
            stage,
            error: stage === 'failed' ? runFailureMessage(run.failure_code) : null,
            // A failed run is final: the same key would only replay it, so Retry needs a fresh one.
            ...(stage === 'failed' ? { idempotencyKey: newIdempotencyKey() } : {}),
          })
        },
      })
      if (ctrl.signal.aborted) return

      if (finalRun.status === 'failed') {
        updatePair(pair.key, {
          runId: finalRun.run_id,
          stage: 'failed',
          error: runFailureMessage(finalRun.failure_code),
        })
      } else {
        updatePair(pair.key, {
          runId: finalRun.run_id,
          stage: 'done',
          error: null,
        })
        qc.invalidateQueries({ queryKey: ['scans'] })
        qc.invalidateQueries({ queryKey: ['scan', finalRun.run_id] })
      }
    } catch (e) {
      if (ctrl.signal.aborted || (e instanceof Error && e.name === 'AbortError')) return
      const msg = !currentPairId ? pairErrorMessage(e) : runErrorMessage(e)
      // A reused key is refused for good, so Retry needs a fresh one.
      updatePair(pair.key, { stage: 'failed', error: msg, ...(isIdempotencyKeyReuse(e) ? { idempotencyKey: newIdempotencyKey() } : {}) })
    } finally {
      if (controllersRef.current.get(pair.key) === ctrl) {
        controllersRef.current.delete(pair.key)
      }
    }
  }

  const readyToSubmit = pairs.filter((p) => p.stage === 'idle' && p.rgb !== null)
  const submittedPairs = pairs.filter((p) => p.stage !== 'idle')
  const hasActive = pairs.some((p) => p.stage === 'uploading' || p.stage === 'queued' || p.stage === 'running')
  const hasDone = pairs.some((p) => p.stage === 'done')
  const hasSubmitted = submittedPairs.length > 0
  const readyCount = pairs.filter((p) => p.rgb !== null).length
  const step = hasDone ? 4 : session ? 3 : sample ? 2 : 1

  const submitAllReady = () => {
    if (!modelConfigured || !session) return
    for (const p of readyToSubmit) {
      void runPair(p)
    }
  }

  const resetPairs = () => {
    abortAll()
    setPairs([makePair(0)])
  }

  const changeSample = () => {
    setSample(null)
    setSession(null)
    resetPairs()
  }

  const newSession = () => {
    setSession(null)
    resetPairs()
  }

  const addPair = () => {
    setPairs((list) => {
      const nextFrame = list.length ? Math.max(...list.map((p) => p.frameIndex)) + 1 : 0
      return [...list, makePair(nextFrame)]
    })
  }

  const removePair = (key: string) => {
    setPairs((list) => {
      const next = list.filter((p) => p.key !== key)
      // Re-index cleanly when no pair has been uploaded yet in this session.
      if (next.every((p) => p.pairId === null && p.stage === 'idle')) {
        return next.map((p, idx) => ({ ...p, frameIndex: idx }))
      }
      return next
    })
  }

  const setPairFile = (key: string, field: 'rgb' | 'nir', file: File | null) => {
    updatePair(key, (prev) => {
      // Once uploaded, the server frame slot is immutable — ignore edits.
      if (prev.pairId !== null) return prev
      return {
        ...prev,
        [field]: file,
        stage: prev.stage === 'failed' ? 'idle' : prev.stage,
        error: prev.stage === 'failed' ? null : prev.error,
      }
    })
  }

  return (
    <>
      <Topbar title="Test grading" subtitle="Register a sample, start a capture session and grade image pairs without a device." />
      <PageBody>
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr] xl:items-start">
          <div className="min-w-0 space-y-4">
            <Card className="p-4">
              <ol className="flex items-center gap-2 sm:gap-3">
                {STEPS.map((label, i) => {
                  const n = i + 1
                  const done = n < step
                  return (
                    <li key={label} className="flex flex-1 items-center gap-2 sm:gap-3">
                      <span
                        className={cn(
                          'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                          n <= step ? 'bg-primary text-primary-fg' : 'bg-muted text-fg-muted',
                        )}
                      >
                        {done ? <Check className="size-3.5" /> : n}
                      </span>
                      <span className="hidden min-w-0 sm:block">
                        <span className="eyebrow block">Step {n}</span>
                        <span className="block truncate text-xs font-semibold">{label}</span>
                      </span>
                      {n < STEPS.length && <span className="h-px flex-1 bg-border" />}
                    </li>
                  )
                })}
              </ol>
            </Card>

            {sample ? (
              <DoneCard
                title="Sample"
                lines={[
                  ['Sample code', sample.sample_code],
                  ['Cultivar', sample.is_pilot && !sample.cultivar_id ? 'Pilot sample (no cultivar)' : cultivarLabel(sampleCultivar, 'Unknown cultivar')],
                  ['Sample ID', sample.sample_id],
                ]}
                action={!hasActive && <ChangeButton onClick={changeSample}>Change sample</ChangeButton>}
              />
            ) : (
              <SampleStep onDone={setSample} />
            )}

            {sample &&
              (session ? (
                <DoneCard
                  title="Capture session"
                  lines={[
                    ['Source', CAPTURE_SOURCE_LABEL[session.capture_source]],
                    ['Started', fmtDateTime(session.started_at)],
                    ['Session ID', session.session_id],
                  ]}
                  action={!hasActive && <ChangeButton onClick={newSession}>New session</ChangeButton>}
                />
              ) : (
                <SessionStep sample={sample} onDone={setSession} />
              ))}

            {session && (
              <>
                {!modelConfigured && (
                  <ErrorState
                    title="Grading model not configured"
                    body="Live grading requires VITE_MODEL_ARTIFACT_ID set to a registered arm A model artifact UUID in your environment (e.g. .env.local). Restart the dashboard after setting it — nothing will be sent until it is configured."
                  />
                )}

                <Card>
                  <CardHeader
                    title="Image pairs"
                    subtitle="Upload original 3-channel RGB PNG or JPEG images (NIR 850 nm is optional)."
                    actions={<Badge tone="outline">{readyCount} ready</Badge>}
                  />
                  <div className="space-y-3 px-4 pb-5 sm:px-5">
                    <p className="flex items-start gap-2 rounded-lg bg-gold/10 px-3 py-2 text-[11px] text-fg-muted">
                      <Info className="mt-0.5 size-3.5 shrink-0 text-gold" />
                      <span>
                        <b className="text-fg">Demo model (arm A, RGB only).</b>{' '}
                        {USE_MOCKS
                          ? 'Running in local demo mode using the server’s upload and grading rules. '
                          : 'Uploads go straight to the api-server using your original files. '}
                        NIR is uploaded and validated if attached, but is not used by arm A. Outputs are image-based <b className="text-fg">estimated</b> results (demo weights for
                        integration testing, not research evidence).
                      </span>
                    </p>

                    {pairs.map((p, i) => {
                      const locked = p.pairId !== null || p.stage === 'uploading' || p.stage === 'queued' || p.stage === 'running' || p.stage === 'done'
                      const canRemove = pairs.length > 1 && p.stage === 'idle' && p.pairId === null
                      const meta = STAGE_META[p.stage]
                      const busy = p.stage === 'uploading' || p.stage === 'queued' || p.stage === 'running'

                      return (
                        <div key={p.key} className="rounded-lg bg-surface-2 p-3">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="eyebrow">Pair {i + 1}</span>
                              <span className="font-mono text-[10px] text-fg-muted">frame {p.frameIndex}</span>
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                              {p.qcUnverified && <Badge tone="gold">Unverified QC</Badge>}
                            </div>
                            {canRemove && (
                              <button type="button" onClick={() => removePair(p.key)} className="text-fg-muted hover:text-danger" aria-label={`Remove pair ${i + 1}`}>
                                <Trash2 className="size-4" />
                              </button>
                            )}
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <Dropzone
                              label="RGB (white light)"
                              hint="PNG or JPEG (3-channel RGB, no alpha)"
                              file={p.rgb}
                              disabled={locked}
                              onFile={(f) => setPairFile(p.key, 'rgb', f)}
                            />
                            <Dropzone
                              label="NIR (850 nm, optional)"
                              hint="Optional — uploaded, not used by arm A"
                              file={p.nir}
                              disabled={locked}
                              onFile={(f) => setPairFile(p.key, 'nir', f)}
                            />
                          </div>

                          {p.stage !== 'idle' && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs">
                              {busy && (
                                <span className="flex min-w-0 items-center gap-2 text-fg-muted">
                                  <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                                  <span className="truncate">
                                    {p.stage === 'uploading'
                                      ? 'Uploading original image pair…'
                                      : p.stage === 'queued'
                                        ? 'Queued on server, waiting for worker…'
                                        : 'Running demo model (arm A)…'}
                                  </span>
                                </span>
                              )}

                              {p.stage === 'done' && p.runId && (
                                <>
                                  <span className="flex items-center gap-1.5 font-medium text-primary">
                                    <Check className="size-3.5 shrink-0" />
                                    Grading complete
                                  </span>
                                  <Button asChild size="sm" variant="outline">
                                    <Link to="/scans/$scanId" params={{ scanId: p.runId }}>
                                      Open scan <ArrowRight />
                                    </Link>
                                  </Button>
                                </>
                              )}

                              {p.stage === 'failed' && (
                                <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                  <p className="flex min-w-0 items-start gap-1.5 text-danger">
                                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                    <span className="break-words">{p.error ?? 'Grading failed.'}</span>
                                  </p>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="shrink-0 self-start sm:self-center"
                                    disabled={!p.rgb || !modelConfigured}
                                    onClick={() => void runPair(p)}
                                  >
                                    <RotateCw /> Retry
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}

                    <button
                      type="button"
                      onClick={addPair}
                      className="flex h-10 w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium hover:bg-surface-2"
                    >
                      <Plus className="size-4" /> Add another pair
                    </button>
                  </div>
                </Card>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button size="lg" className="w-full" disabled={!readyToSubmit.length || !modelConfigured} onClick={submitAllReady}>
                    {hasActive ? (
                      <>
                        <Loader2 className="animate-spin" /> {readyToSubmit.length ? `Submit ${readyToSubmit.length} more` : 'Grading…'}
                      </>
                    ) : readyToSubmit.length > 1 ? (
                      `Submit ${readyToSubmit.length} pairs for grading`
                    ) : (
                      'Submit for grading'
                    )}
                  </Button>
                  {hasSubmitted && !hasActive && (
                    <Button size="lg" variant="outline" className="w-full sm:w-auto sm:shrink-0" onClick={changeSample}>
                      <RotateCcw /> Start a new test
                    </Button>
                  )}
                </div>
                {!readyCount && <p className="-mt-2 text-center text-[11px] text-fg-muted">Add at least one RGB image (NIR is optional for arm A).</p>}
              </>
            )}
          </div>

          <Card className="min-w-0 xl:sticky xl:top-20">
            <CardHeader
              title="Result"
              subtitle="One grading run per pair (demo model, arm A — RGB only)."
              actions={USE_MOCKS ? <Badge tone="gold">Demo</Badge> : <Badge tone="outline">Arm A · Demo model</Badge>}
            />
            <div className="space-y-3 px-4 pb-5 sm:px-5">
              {!hasSubmitted ? (
                <EmptyState
                  title="No result yet"
                  body={
                    step < 3 ? 'Finish the sample and session steps, then add image pairs.' : 'Submit an RGB image pair to track progress and open the estimated chalkiness result.'
                  }
                />
              ) : (
                pairs.map((p, i) => {
                  if (p.stage === 'idle') return null
                  if (p.stage === 'done' && p.runId) {
                    return <PairRunResult key={p.key} pairNumber={i + 1} runId={p.runId} qcUnverified={p.qcUnverified} />
                  }
                  const meta = STAGE_META[p.stage]
                  return (
                    <div key={p.key} className="rounded-lg bg-surface-2 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="eyebrow">Pair {i + 1}</span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      {p.stage === 'failed' ? (
                        <div className="mt-2 space-y-2">
                          <p className="text-xs break-words text-danger">{p.error ?? 'Grading failed.'}</p>
                          <Button size="sm" variant="outline" className="w-full" disabled={!p.rgb || !modelConfigured} onClick={() => void runPair(p)}>
                            <RotateCw /> Retry pair {i + 1}
                          </Button>
                        </div>
                      ) : (
                        <p className="mt-2 flex items-center gap-2 text-xs text-fg-muted">
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                          <span>{p.stage === 'uploading' ? 'Uploading image pair…' : p.stage === 'queued' ? 'Queued for grading…' : 'Running demo model (arm A)…'}</span>
                        </p>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  )
}

/** Loads the finished run summary using the same query key as `/scans/$scanId` and links straight to it. */
function PairRunResult({ pairNumber, runId, qcUnverified }: { pairNumber: number; runId: string; qcUnverified: boolean }) {
  const { data: scan, isLoading } = useQuery({
    queryKey: ['scan', runId],
    queryFn: () => getScan(runId),
  })

  return (
    <div className="rounded-lg bg-surface-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="eyebrow">Pair {pairNumber}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {qcUnverified && <Badge tone="gold">Unverified QC</Badge>}
          <Badge tone="green">Done</Badge>
        </div>
      </div>

      {isLoading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-4 w-44" />
        </div>
      ) : scan?.chalk ? (
        <>
          <span className="mt-2 block text-xs text-fg-muted">Estimated chalkiness at the 0.50 threshold</span>
          <div className="mt-1 flex flex-wrap items-end gap-x-5 gap-y-1">
            <ChalkPct pct={scan.chalk.count_chalky_pct} className="font-serif text-4xl font-normal" />
            <div className="pb-1 text-xs text-fg-muted">
              mean R_chalk <b className="text-fg tabular-nums">{scan.chalk.mean_r_chalk.toFixed(3)}</b> across {scan.chalk.kernel_count} kernels
            </div>
          </div>

          {scan.grade && scan.factors ? (
            <>
              <div className="eyebrow mt-4">Estimated PNS grade</div>
              <div className="mt-1 font-serif text-2xl">{GRADE_LABEL[scan.grade]}</div>
              <div className="eyebrow mt-3 mb-1.5">Limiting factor (estimated)</div>
              <div className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2 text-xs">
                <span className="capitalize">{scan.limitingFactor ?? 'none'}</span>
              </div>
              <div className="mt-3 space-y-2.5">
                {FACTORS.map((f) => (
                  <div key={f}>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-fg-muted">{FACTOR_LABEL[f]}</span>
                      <span className="font-semibold tabular-nums">{scan.factors![f].toFixed(2)}%</span>
                    </div>
                    <Progress value={(scan.factors![f] / THRESHOLDS.g5[f]) * 100} color="var(--gold)" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-3 text-xs text-fg-muted">No eligible rice kernels measured for an estimated PNS grade.</p>
          )}
        </>
      ) : (
        <p className="mt-2 text-xs text-fg-muted">Grading finished. Open the scan to inspect the full result.</p>
      )}

      <Button asChild variant="outline" size="sm" className="mt-4 w-full">
        <Link to="/scans/$scanId" params={{ scanId: runId }}>
          <ArrowRight /> Open full scan
        </Link>
      </Button>
    </div>
  )
}

/** Step 1: register a new sample (POST /v1/samples) or pick an existing one (GET /v1/samples). */
function SampleStep({ onDone }: { onDone: (s: Sample) => void }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [code, setCode] = useState('')
  const [isPilot, setIsPilot] = useState(false)
  const [cultivarId, setCultivarId] = useState('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [pickedId, setPickedId] = useState('')

  // One id per set of details, so retrying after a dropped connection returns the saved sample instead of
  // creating a second one; changing any detail starts a new registration.
  const attemptId = useMemo(() => newId(), [code, isPilot, cultivarId, note])

  const { data: cultivars } = useQuery({ queryKey: ['cultivars'], queryFn: listAllCultivars })
  const cultivarById = useMemo(() => new Map((cultivars ?? []).map((c) => [c.cultivar_id, c])), [cultivars])
  const samples = useQuery({ queryKey: ['samples'], queryFn: () => listSamples({ limit: 1000 }), enabled: mode === 'existing' })
  const newestFirst = useMemo(() => [...(samples.data?.items ?? [])].reverse(), [samples.data])

  const create = useMutation({
    mutationFn: () =>
      createSample({
        sample_id: attemptId,
        sample_code: code.trim(),
        is_pilot: isPilot,
        cultivar_id: cultivarId || null,
        provenance_note: note.trim() || null,
      }),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ['samples'] })
      onDone(s)
    },
  })

  const problems = {
    code: !code.trim() ? 'Enter a sample code.' : undefined,
    cultivar: !isPilot && !cultivarId ? 'Choose the cultivar, or mark this as a pilot sample.' : undefined,
    note: note.length > NOTE_MAX ? `Keep the note under ${NOTE_MAX} characters.` : undefined,
  }
  const valid = !problems.code && !problems.cultivar && !problems.note

  return (
    <Card>
      <CardHeader
        title="Sample"
        subtitle="The physical rice sample these images come from."
        actions={
          <Tabs
            value={mode}
            onChange={setMode}
            className="rounded-lg bg-surface-2 p-1"
            items={[
              { value: 'new', label: 'New' },
              { value: 'existing', label: 'Existing' },
            ]}
          />
        }
      />
      {mode === 'new' ? (
        <form
          className="grid gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-5"
          onSubmit={(e) => {
            e.preventDefault()
            setTouched(true)
            if (valid) create.mutate()
          }}
        >
          <Field label="Sample code" htmlFor="sample-code">
            <Input id="sample-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. GV-2026-0001" />
            <FieldError>{touched ? problems.code : undefined}</FieldError>
          </Field>
          <Field label="Cultivar" htmlFor="sample-cultivar">
            <CultivarSelect id="sample-cultivar" value={cultivarId} onChange={(id) => setCultivarId(id)} placeholder={isPilot ? 'None (pilot sample)' : 'Choose a cultivar'} />
            <FieldError>{touched ? problems.cultivar : undefined}</FieldError>
          </Field>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-surface-2 p-3 sm:col-span-2">
            <input type="checkbox" checked={isPilot} onChange={(e) => setIsPilot(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              <span className="block text-xs font-semibold">Pilot sample</span>
              <span className="block text-[11px] text-fg-muted">For trial runs, such as tuning the feeder. Pilot samples may have no cultivar.</span>
            </span>
          </label>
          <Field label="Provenance note (optional)" htmlFor="sample-note" className="sm:col-span-2">
            <Textarea id="sample-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where the sample came from, milling date, lot…" className="min-h-20" />
            <FieldError>{problems.note}</FieldError>
          </Field>
          {create.isError && <StepError error={create.error} className="sm:col-span-2" />}
          <Button type="submit" className="sm:col-span-2" disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" />} Register sample
          </Button>
        </form>
      ) : (
        <div className="space-y-3 px-4 pb-5 sm:px-5">
          {samples.isLoading ? (
            <Skeleton className="h-10" />
          ) : samples.isError ? (
            <QueryError error={samples.error} what="samples" onRetry={() => samples.refetch()} />
          ) : !newestFirst.length ? (
            <EmptyState title="No samples yet" body="Register a new sample instead." />
          ) : (
            <>
              <Field label="Sample" htmlFor="sample-pick">
                <Select id="sample-pick" value={pickedId} onChange={(e) => setPickedId(e.target.value)}>
                  <option value="">Choose a sample</option>
                  {newestFirst.map((s) => (
                    <option key={s.sample_id} value={s.sample_id}>
                      {s.sample_code}, {s.is_pilot && !s.cultivar_id ? 'pilot' : cultivarLabel(cultivarById.get(s.cultivar_id ?? '') ?? null, 'unknown cultivar')}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button
                className="w-full"
                disabled={!pickedId}
                onClick={() => {
                  const s = newestFirst.find((x) => x.sample_id === pickedId)
                  if (s) onDone(s)
                }}
              >
                Use this sample
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  )
}

/** Step 2: start a capture session for the sample (POST /v1/sessions). */
function SessionStep({ sample, onDone }: { sample: Sample; onDone: (s: CaptureSession) => void }) {
  const [source] = useState<CaptureSource>('dataset_replay')
  const [startedAt, setStartedAt] = useState(localNow)
  const [notes, setNotes] = useState('')
  const attemptId = useMemo(() => newId(), [sample.sample_id, startedAt, notes])

  const start = useMutation({
    mutationFn: () =>
      createSession({
        session_id: attemptId,
        sample_id: sample.sample_id,
        capture_source: source,
        started_at: new Date(startedAt).toISOString(),
        notes: notes.trim() || null,
      }),
    onSuccess: onDone,
  })
  const tooLong = notes.length > NOTE_MAX

  return (
    <Card>
      <CardHeader title="Capture session" subtitle="One sitting of image capture for this sample." />
      <form
        className="grid gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (startedAt && !tooLong) start.mutate()
        }}
      >
        <Field label="Capture source" htmlFor="session-source">
          <Select id="session-source" value={source} disabled>
            {(Object.keys(CAPTURE_SOURCE_LABEL) as CaptureSource[]).map((s) => (
              <option key={s} value={s}>
                {CAPTURE_SOURCE_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Started" htmlFor="session-start">
          <Input id="session-start" type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} required />
        </Field>
        <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-[11px] text-fg-muted sm:col-span-2">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Images uploaded here are saved captures, so they use the dataset replay source. The device sources need a registered device, which the server does not support yet
          (backend #17).
        </p>
        <Field label="Notes (optional)" htmlFor="session-notes" className="sm:col-span-2">
          <Textarea id="session-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Lighting, operator remarks…" className="min-h-20" />
          <FieldError>{tooLong ? `Keep the notes under ${NOTE_MAX} characters.` : undefined}</FieldError>
        </Field>
        {start.isError && <StepError error={start.error} className="sm:col-span-2" />}
        <Button type="submit" className="sm:col-span-2" disabled={start.isPending || !startedAt}>
          {start.isPending && <Loader2 className="animate-spin" />} Start session
        </Button>
      </form>
    </Card>
  )
}

function DoneCard({ title, lines, action }: { title: string; lines: [string, string][]; action?: React.ReactNode }) {
  return (
    <Card className="p-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-full bg-success/15 text-success">
            <Check className="size-3.5" />
          </span>
          <h2 className="text-sm font-semibold">{title}</h2>
        </div>
        {action}
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
        {lines.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="eyebrow">{k}</dt>
            <dd className={cn('mt-0.5 truncate font-medium', k.endsWith('ID') && 'font-mono text-[11px] text-fg-muted')} title={v}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function ChangeButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      {children}
    </Button>
  )
}

function StepError({ error, className }: { error: unknown; className?: string }) {
  return <p className={cn('rounded-md bg-danger/10 px-3 py-2 text-xs text-danger', className)}>{captureErrorMessage(error)}</p>
}

function Field({ label, htmlFor, className, children }: { label: string; htmlFor?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-lg bg-surface-2 p-3', className)}>
      <label htmlFor={htmlFor} className="eyebrow mb-1.5 block">
        {label}
      </label>
      {children}
    </div>
  )
}

function Dropzone({ label, hint, file, disabled, onFile }: { label: string; hint: string; file: File | null; disabled?: boolean; onFile: (f: File | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return setUrl(null)
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  const openPicker = () => {
    if (!disabled) ref.current?.click()
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={openPicker}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openPicker()}
      onDragOver={(e) => {
        if (disabled) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (disabled) return
        const f = e.dataTransfer.files[0]
        if (f) onFile(f)
      }}
      className={cn(
        'relative flex min-h-32 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-dashed bg-surface p-4 text-center',
        disabled ? 'cursor-default opacity-75' : 'cursor-pointer',
        over ? 'border-primary bg-primary/5' : 'border-gold/60',
      )}
    >
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/*"
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          if (f) onFile(f)
          // Reset input so re-selecting the same file after fixing/clearing still fires onChange.
          e.target.value = ''
        }}
      />
      {url ? (
        <>
          <img src={url} alt={label} className="absolute inset-0 h-full w-full object-cover opacity-80" />
          {!disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onFile(null)
              }}
              aria-label={`Clear ${label}`}
              className="absolute top-2 right-2 z-10 flex size-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80"
            >
              <X className="size-3.5" />
            </button>
          )}
          <span className="relative max-w-full truncate rounded bg-black/65 px-2 py-1 text-[11px] text-white" title={file!.name}>
            {label}: {file!.name}
          </span>
        </>
      ) : (
        <>
          <span className="flex size-8 items-center justify-center rounded-md bg-muted">
            <ImageUp className="size-4" />
          </span>
          <span className="text-xs font-semibold">{label}</span>
          <span className="text-[11px] text-fg-muted">{hint}</span>
        </>
      )}
    </div>
  )
}
