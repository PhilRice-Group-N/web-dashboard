import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { describeError } from '@/lib/errors'
import { ArrowRight, Check, ImageUp, Info, Loader2, Plus, Trash2 } from 'lucide-react'
import { listDevices, submitTestGrading } from '@/api'
import { ChalkPct } from '@/components/grade'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, EmptyState, ErrorState, Input, Progress, Select } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, GRADE_LABEL, THRESHOLDS } from '@/lib/grading'
import { cn } from '@/lib/utils'

type Pair = { white: File | null; ir: File | null }

export default function TestGradingPage() {
  const qc = useQueryClient()
  const { data: devices } = useQuery({ queryKey: ['devices'], queryFn: listDevices })
  const [deviceId, setDeviceId] = useState('')
  const [operator, setOperator] = useState('')
  const [sessionName, setSessionName] = useState('')
  const [variety, setVariety] = useState('')
  const [pairs, setPairs] = useState<Pair[]>([{ white: null, ir: null }])

  useEffect(() => {
    if (!deviceId && devices?.length) setDeviceId(devices[0]!.id)
  }, [devices, deviceId])

  const submit = useMutation({
    mutationFn: () => submitTestGrading({ deviceId, operator, sessionName, variety, pairs }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scans'] }),
  })

  const complete = pairs.filter((p) => p.white && p.ir).length
  const sessionDone = !!deviceId && !!sessionName.trim()
  const step = submit.data ? 3 : sessionDone ? 2 : 1
  const result = submit.data

  return (
    <>
      <Topbar title="Test grading" subtitle="Upload image pairs to validate grading without a device." />
      <PageBody>
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr] xl:items-start">
          <div className="space-y-4">
            <Card className="p-4">
              <ol className="flex items-center gap-2 sm:gap-3">
                {['Session details', 'Image pairs', 'Result'].map((label, i) => {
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
                        <span className="eyebrow block">{label}</span>
                        <span className="block truncate text-xs font-semibold">{label}</span>
                      </span>
                      {n < 3 && <span className="h-px flex-1 bg-border" />}
                    </li>
                  )
                })}
              </ol>
            </Card>

            <Card>
              <CardHeader title="Session" subtitle="Name the session so you can find its results later in Results and Analytics." />
              <div className="grid gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-5">
                <Field label="Device">
                  <Select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} aria-label="Device">
                    {devices?.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}, {d.region} ({d.id.slice(0, 8)})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Operator">
                  <Input value={operator} onChange={(e) => setOperator(e.target.value)} placeholder="e.g. web-tester" />
                </Field>
                <Field label="Session name">
                  <Input value={sessionName} onChange={(e) => setSessionName(e.target.value)} placeholder="e.g. smoke-test-1" />
                </Field>
                <Field label="Rice variety">
                  <Input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="e.g. Jasmine" />
                </Field>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Image pairs"
                subtitle="Each pair is one white-light (RGB) capture and its matching 850 nm NIR capture of the same frame."
                actions={<Badge tone="outline">{complete} complete</Badge>}
              />
              <div className="space-y-3 px-4 pb-5 sm:px-5">
                {pairs.map((p, i) => (
                  <div key={i} className="rounded-lg bg-surface-2 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="eyebrow">Pair {i + 1}</span>
                      {pairs.length > 1 && (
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
                <button
                  type="button"
                  onClick={() => setPairs([...pairs, { white: null, ir: null }])}
                  className="flex h-10 w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium hover:bg-surface-2"
                >
                  <Plus className="size-4" /> Add another pair
                </button>
                <p className="flex items-start gap-2 rounded-lg bg-gold/10 px-3 py-2 text-[11px] text-fg-muted">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-gold" /> Images are graded with the same model and PNS thresholds as edge devices. Results are saved as a normal
                  scan tagged with this session.
                </p>
              </div>
            </Card>

            {submit.isError && <SubmitError error={submit.error} />}
            <Button size="lg" className="w-full" disabled={!sessionDone || !complete || submit.isPending} onClick={() => submit.mutate()}>
              {submit.isPending ? (
                <>
                  <Loader2 className="animate-spin" /> Grading…
                </>
              ) : (
                'Submit for analysis'
              )}
            </Button>
            {(!sessionDone || !complete) && <p className="-mt-2 text-center text-[11px] text-fg-muted">Choose a device, name the session and add at least one complete pair.</p>}
          </div>

          <Card className="xl:sticky xl:top-20">
            <CardHeader title="Result" subtitle="The chalkiness result appears here after submission." />
            <div className="px-4 pb-5 sm:px-5">
              {!result ? (
                <EmptyState title={submit.isPending ? 'Analysing…' : 'No result yet'} body="Submit image pairs to see the chalky %, mean R_chalk and the estimated PNS grade." />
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block rounded-lg bg-surface-2 p-3">
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
    </label>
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
