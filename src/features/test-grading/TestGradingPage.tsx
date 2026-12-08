import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { describeError } from '@/lib/errors'
import { ArrowRight, Check, ImageUp, Info, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { submitTestGrading } from '@/api'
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
import { useCurrentUser } from '@/auth'
import { CultivarSelect } from '@/components/CultivarSelect'
import { ChalkPct } from '@/components/grade'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, EmptyState, ErrorState, FieldError, Input, Progress, QueryError, Select, Skeleton, Tabs, Textarea } from '@/components/ui/primitives'
import { cultivarLabel } from '@/lib/cultivar'
import { FACTORS, FACTOR_LABEL, GRADE_LABEL, THRESHOLDS } from '@/lib/grading'
import { cn, fmtDateTime } from '@/lib/utils'

type Pair = { white: File | null; ir: File | null }

const STEPS = ['Sample', 'Capture session', 'Image pairs', 'Result'] as const

/** "YYYY-MM-DDTHH:mm" in local time, for a datetime-local input. */
const localNow = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

/**
 * Test Grading follows the api-server's capture steps: register (or pick) a sample, start a capture session,
 * then add image pairs. Samples, sessions and cultivars use the real server when mocks are off; image upload
 * (backend #11) and grading runs (#13–#15) are not on the server yet, so the result is a demo result.
 */
export default function TestGradingPage() {
  const qc = useQueryClient()
  const user = useCurrentUser()
  const { data: cultivars } = useQuery({ queryKey: ['cultivars'], queryFn: listAllCultivars })
  const cultivarById = useMemo(() => new Map((cultivars ?? []).map((c) => [c.cultivar_id, c])), [cultivars])

  const [sample, setSample] = useState<Sample | null>(null)
  const [session, setSession] = useState<CaptureSession | null>(null)
  const [pairs, setPairs] = useState<Pair[]>([{ white: null, ir: null }])

  const sampleCultivar = sample?.cultivar_id ? (cultivarById.get(sample.cultivar_id) ?? null) : null

  const submit = useMutation({
    mutationFn: () =>
      submitTestGrading({
        sampleId: sample!.sample_id,
        sessionId: session!.session_id,
        cultivar: sampleCultivar && { cultivar_id: sampleCultivar.cultivar_id, nsic_code: sampleCultivar.nsic_code, common_name: sampleCultivar.common_name },
        operator: user?.displayName ?? '',
        pairs,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scans'] }),
  })

  const complete = pairs.filter((p) => p.white && p.ir).length
  const result = submit.data
  const step = result ? 4 : session ? 3 : sample ? 2 : 1

  const changeSample = () => {
    setSample(null)
    setSession(null)
    submit.reset()
  }
  const startOver = () => {
    changeSample()
    setPairs([{ white: null, ir: null }])
  }

  return (
    <>
      <Topbar title="Test grading" subtitle="Register a sample, start a capture session and grade image pairs without a device." />
      <PageBody>
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr] xl:items-start">
          <div className="space-y-4">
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
                action={!result && <ChangeButton onClick={changeSample}>Change sample</ChangeButton>}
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
                  action={
                    !result && (
                      <ChangeButton
                        onClick={() => {
                          setSession(null)
                          submit.reset()
                        }}
                      >
                        New session
                      </ChangeButton>
                    )
                  }
                />
              ) : (
                <SessionStep sample={sample} onDone={setSession} />
              ))}

            {session && (
              <>
                <Card>
                  <CardHeader
                    title="Image pairs"
                    subtitle="Each pair is one white-light (RGB) capture and its matching 850 nm NIR capture of the same frame."
                    actions={<Badge tone="outline">{complete} complete</Badge>}
                  />
                  <div className="space-y-3 px-4 pb-5 sm:px-5">
                    <p className="flex items-start gap-2 rounded-lg bg-gold/10 px-3 py-2 text-[11px] text-fg-muted">
                      <Info className="mt-0.5 size-3.5 shrink-0 text-gold" />
                      <span>
                        <b className="text-fg">Demo result.</b> Uploading images to the server and grading runs are not available yet (backend #11 and #13–#15), so the images stay
                        in your browser and the result below is demo data. The sample and session above are {USE_MOCKS ? 'saved in demo mode' : 'saved on the server'}.
                      </span>
                    </p>
                    {pairs.map((p, i) => (
                      <div key={i} className="rounded-lg bg-surface-2 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="eyebrow">Pair {i + 1}</span>
                          {pairs.length > 1 && !result && (
                            <button
                              type="button"
                              onClick={() => setPairs(pairs.filter((_, j) => j !== i))}
                              className="text-fg-muted hover:text-danger"
                              aria-label={`Remove pair ${i + 1}`}
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Dropzone label="RGB (white light)" file={p.white} onFile={(f) => setPairs(pairs.map((x, j) => (j === i ? { ...x, white: f } : x)))} />
                          <Dropzone label="NIR (850 nm)" file={p.ir} onFile={(f) => setPairs(pairs.map((x, j) => (j === i ? { ...x, ir: f } : x)))} />
                        </div>
                      </div>
                    ))}
                    {!result && (
                      <button
                        type="button"
                        onClick={() => setPairs([...pairs, { white: null, ir: null }])}
                        className="flex h-10 w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium hover:bg-surface-2"
                      >
                        <Plus className="size-4" /> Add another pair
                      </button>
                    )}
                  </div>
                </Card>

                {submit.isError && <SubmitError error={submit.error} />}
                {result ? (
                  <Button size="lg" variant="outline" className="w-full" onClick={startOver}>
                    <RotateCcw /> Start a new test
                  </Button>
                ) : (
                  <>
                    <Button size="lg" className="w-full" disabled={!complete || submit.isPending} onClick={() => submit.mutate()}>
                      {submit.isPending ? (
                        <>
                          <Loader2 className="animate-spin" /> Grading…
                        </>
                      ) : (
                        'Submit for analysis'
                      )}
                    </Button>
                    {!complete && <p className="-mt-2 text-center text-[11px] text-fg-muted">Add at least one complete RGB + NIR pair.</p>}
                  </>
                )}
              </>
            )}
          </div>

          <Card className="xl:sticky xl:top-20">
            <CardHeader title="Result" subtitle="The chalkiness result appears here after submission." actions={result && <Badge tone="gold">Demo</Badge>} />
            <div className="px-4 pb-5 sm:px-5">
              {!result ? (
                <EmptyState
                  title={submit.isPending ? 'Analysing…' : 'No result yet'}
                  body={
                    step < 3 ? 'Finish the sample and session steps, then add image pairs.' : 'Submit image pairs to see the chalky %, mean R_chalk and the estimated PNS grade.'
                  }
                />
              ) : (
                <div className="rounded-lg bg-surface-2 p-4">
                  <span className="text-xs text-fg-muted">Chalkiness at the 0.50 threshold</span>
                  <div className="mt-1 flex items-end gap-5">
                    <ChalkPct pct={result.chalk!.count_chalky_pct} className="font-serif text-4xl font-normal" />
                    <div className="pb-1 text-xs text-fg-muted">
                      mean R_chalk <b className="text-fg tabular-nums">{result.chalk!.mean_r_chalk.toFixed(3)}</b> across {result.chalk!.kernel_count} kernels
                    </div>
                  </div>
                  <div className="eyebrow mt-5">Estimated PNS grade</div>
                  <div className="mt-1 font-serif text-2xl">{GRADE_LABEL[result.grade!]}</div>
                  <div className="eyebrow mt-4 mb-1.5">Limiting factor</div>
                  <div className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2 text-xs">
                    <span className="capitalize">{result.limitingFactor ?? 'none'}</span>
                  </div>
                  <div className="mt-4 space-y-3">
                    {FACTORS.map((f) => (
                      <div key={f}>
                        <div className="mb-1 flex justify-between text-[11px]">
                          <span className="text-fg-muted">{FACTOR_LABEL[f]}</span>
                          <span className="font-semibold">{result.factors![f].toFixed(2)}%</span>
                        </div>
                        <Progress value={(result.factors![f] / THRESHOLDS.g5[f]) * 100} color="var(--gold)" />
                      </div>
                    ))}
                  </div>
                  <Button asChild variant="outline" size="sm" className="mt-4 w-full">
                    <Link to="/scans/$scanId" params={{ scanId: result.id }}>
                      <ArrowRight /> Open full scan
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </PageBody>
    </>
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
      <div className="flex items-start justify-between gap-3">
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

function Dropzone({ label, file, onFile }: { label: string; file: File | null; onFile: (f: File | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return setUrl(null)
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => ref.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files[0]
        if (f?.type.startsWith('image/')) onFile(f)
      }}
      className={cn(
        'relative flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-dashed bg-surface p-4 text-center',
        over ? 'border-primary bg-primary/5' : 'border-gold/60',
      )}
    >
      <input ref={ref} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      {url ? (
        <>
          <img src={url} alt={label} className="absolute inset-0 h-full w-full object-cover opacity-80" />
          <span className="relative rounded bg-black/60 px-2 py-1 text-[11px] text-white">
            {label}: {file!.name}
          </span>
        </>
      ) : (
        <>
          <span className="flex size-8 items-center justify-center rounded-md bg-muted">
            <ImageUp className="size-4" />
          </span>
          <span className="text-xs font-semibold">{label}</span>
          <span className="text-[11px] text-fg-muted">Drop image, tap to choose or take a photo</span>
        </>
      )}
    </div>
  )
}

function SubmitError({ error }: { error: unknown }) {
  const info = describeError(error, 'Test grading')
  // Validation problems (e.g. a missing NIR image) read better with the server's own message.
  return <ErrorState title="Submission failed" body={info.requestId ? `${info.body} (Request ID: ${info.requestId})` : info.body} />
}
