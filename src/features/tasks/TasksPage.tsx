import { useEffect, useMemo, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, EyeOff, Info, RotateCw, Scale } from 'lucide-react'
import {
  EVALUATOR_ASSIGNMENTS_QUERY_KEY,
  evaluationErrorMessage,
  evaluatorAssignmentsQueryOptions,
  getAdjudicationTask,
  getBlindedTask,
  isInsufficientRaters,
  isProtocolNotApproved,
  isSubmissionConflict,
  submitAdjudication,
  submitJudgment,
  type BlindedKernel,
  type BlindedTask,
  type EvaluatorAssignment,
  type EvaluatorAssignmentsPage,
  type EvaluatorJudgment,
} from '@/api/evaluation'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, Chip, EmptyState, ErrorState, Label, Progress, QueryError, Skeleton, Textarea } from '@/components/ui/primitives'
import { Sheet } from '@/components/ui/sheet'
import { useIsMobile } from '@/lib/useMediaQuery'
import { cn, shortId } from '@/lib/utils'
import { BlindedImageViewer, BlindedKernelCrop, useEvaluatorImageUrl, type EvaluatorImageState } from './BlindedImageViewer'

const flat = (d: InfiniteData<EvaluatorAssignmentsPage> | undefined) => d?.pages.flatMap((p) => p.items) ?? []

const JUDGMENT_OPTIONS: { value: EvaluatorJudgment; label: string; hint: string }[] = [
  { value: 'chalky', label: 'Chalky', hint: 'At least half of the visible grain area appears chalky.' },
  { value: 'not_chalky', label: 'Not chalky', hint: 'Less than half of the visible grain area appears chalky.' },
  { value: 'cannot_judge', label: "Can't judge", hint: 'Kernel is obscured, out of focus, or cannot be assessed.' },
]

const JUDGMENT_LABEL: Record<string, string> = {
  chalky: 'Chalky',
  not_chalky: 'Not chalky',
  cannot_judge: "Can't judge",
}

const JUDGMENT_TONE: Record<string, 'gold' | 'green' | 'neutral'> = {
  chalky: 'gold',
  not_chalky: 'green',
  cannot_judge: 'neutral',
}

/** Evaluator home: blinded rating and adjudication assignments against `/v1/evaluator/*`. */
export default function TasksPage() {
  const [active, setActive] = useState<EvaluatorAssignment | null>(null)
  const [protocolBlocked, setProtocolBlocked] = useState(false)

  if (active) {
    return <AssignmentWorkspace assignment={active} protocolBlocked={protocolBlocked} onProtocolBlocked={() => setProtocolBlocked(true)} onBack={() => setActive(null)} />
  }

  return <AssignmentsListView protocolBlocked={protocolBlocked} onOpen={setActive} />
}

function ProtocolGateBanner() {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-[color-mix(in_oklab,var(--warning)_10%,var(--surface))] px-4 py-3 text-xs">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        <p className="font-semibold">Evaluation isn&apos;t open yet; the protocol hasn&apos;t been approved.</p>
        <p className="mt-0.5 text-fg-muted">
          You can inspect your assigned images and reference kernels, but submitting judgments is disabled until the server protocol version is approved.
        </p>
      </div>
    </div>
  )
}

// ---------- Open assignments list ----------

function AssignmentsListView({ protocolBlocked, onOpen }: { protocolBlocked: boolean; onOpen: (a: EvaluatorAssignment) => void }) {
  const query = useInfiniteQuery(evaluatorAssignmentsQueryOptions())
  const items = flat(query.data)
  const ratings = useMemo(() => items.filter((a) => a.kind === 'rating'), [items])
  const adjudications = useMemo(() => items.filter((a) => a.kind === 'adjudication'), [items])

  return (
    <>
      <Topbar
        title="Evaluation tasks"
        subtitle="Blinded rating and adjudication assignments."
        actions={
          <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            <RotateCw className={cn(query.isFetching && 'animate-spin')} /> Refresh
          </Button>
        }
      />
      <PageBody>
        {protocolBlocked && <ProtocolGateBanner />}

        <div className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 px-4 py-3 text-xs text-fg-muted">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            Blinded workspace: model predictions, scores, and run details are hidden. Completed rating assignments automatically leave this open list once every kernel is
            submitted.
          </p>
        </div>

        {query.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : query.error ? (
          <QueryError error={query.error} what="your evaluation tasks" onRetry={() => query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-5" />}
            title="No open evaluation tasks"
            body="When a researcher assigns you kernels to rate or adjudicate, they appear here. Completed tasks are removed from your open queue."
          />
        ) : (
          <div className="space-y-5">
            <AssignmentSection
              title="Rating assignments"
              subtitle="Judge each numbered reference kernel independently without seeing AI outputs."
              items={ratings}
              emptyText="No open rating assignments."
              actionLabel="Open rating"
              onOpen={onOpen}
            />
            <AssignmentSection
              title="Adjudication assignments"
              subtitle="Resolve kernels with blinded primary ratings and record the final decision."
              items={adjudications}
              emptyText="No open adjudication assignments."
              actionLabel="Open adjudication"
              onOpen={onOpen}
            />
            {query.hasNextPage && (
              <div className="flex justify-center pt-1">
                <Button variant="outline" size="sm" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                  {query.isFetchingNextPage ? 'Loading more…' : 'Load more assignments'}
                </Button>
              </div>
            )}
          </div>
        )}
      </PageBody>
    </>
  )
}

function AssignmentSection({
  title,
  subtitle,
  items,
  emptyText,
  actionLabel,
  onOpen,
}: {
  title: string
  subtitle: string
  items: EvaluatorAssignment[]
  emptyText: string
  actionLabel: string
  onOpen: (a: EvaluatorAssignment) => void
}) {
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {title}
            <Badge tone={items.length > 0 ? 'green' : 'neutral'}>{items.length}</Badge>
          </span>
        }
        subtitle={subtitle}
      />
      <div className="border-t border-border p-4 sm:p-5">
        {items.length === 0 ? (
          <p className="text-xs text-fg-muted">{emptyText}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((a) => (
              <div
                key={a.assignment_id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-2/60 p-4 transition-colors hover:border-primary/40"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone={a.kind === 'adjudication' ? 'gold' : 'blue'}>{a.kind === 'adjudication' ? 'Adjudication' : 'Rating'}</Badge>
                    <Badge tone="outline" dot>
                      Open
                    </Badge>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-fg-muted">Image pair</p>
                    <p className="truncate font-mono text-sm font-medium">{shortId(a.pair_id, 18)}</p>
                  </div>
                  <p className="truncate font-mono text-[11px] text-fg-muted">Assignment {shortId(a.assignment_id, 14)}</p>
                </div>
                <Button size="sm" variant="primary" className="w-full justify-center" onClick={() => onOpen(a)}>
                  {a.kind === 'adjudication' ? <Scale /> : <ClipboardList />}
                  {actionLabel}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}

// ---------- Active assignment workspace ----------

function AssignmentWorkspace({
  assignment,
  protocolBlocked,
  onProtocolBlocked,
  onBack,
}: {
  assignment: EvaluatorAssignment
  protocolBlocked: boolean
  onProtocolBlocked: () => void
  onBack: () => void
}) {
  const query = useQuery({
    queryKey: ['evaluator-blinded-task', assignment.pair_id],
    queryFn: () => getBlindedTask(assignment.pair_id),
  })

  const heading = assignment.kind === 'adjudication' ? 'Adjudication task' : 'Blinded rating task'

  return (
    <>
      <Topbar
        title={heading}
        subtitle={`Pair ${shortId(assignment.pair_id, 16)}`}
        actions={
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft /> All tasks
          </Button>
        }
      />
      <PageBody>
        {protocolBlocked && <ProtocolGateBanner />}

        {query.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
            <Skeleton className="aspect-[4/3] w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
        ) : query.error || !query.data ? (
          <QueryError error={query.error ?? new Error('This evaluation task returned no data.')} what="this evaluation task" onRetry={() => query.refetch()} />
        ) : (
          <TaskBody assignment={assignment} task={query.data} onProtocolBlocked={onProtocolBlocked} onBack={onBack} />
        )}
      </PageBody>
    </>
  )
}

function TaskBody({ assignment, task, onProtocolBlocked, onBack }: { assignment: EvaluatorAssignment; task: BlindedTask; onProtocolBlocked: () => void; onBack: () => void }) {
  const isMobile = useIsMobile()
  const qc = useQueryClient()
  const rgb = useEvaluatorImageUrl(task.rgb_asset_url)
  const [mode, setMode] = useState<'rgb' | 'nir'>('rgb')
  const [selectedId, setSelectedId] = useState<string | null>(() => task.reference_kernels[0]?.id ?? null)
  const [doneIds, setDoneIds] = useState<Set<string>>(() => new Set())
  const [sheetOpen, setSheetOpen] = useState(false)
  const [infoNotice, setInfoNotice] = useState<string | null>(null)

  const kernels = task.reference_kernels
  const total = kernels.length
  const doneCount = doneIds.size
  const allDone = total > 0 && doneCount >= total

  useEffect(() => {
    if (!selectedId && kernels[0]) setSelectedId(kernels[0].id)
  }, [kernels, selectedId])

  const selectedIndex = kernels.findIndex((k) => k.id === selectedId)
  const selectedKernel: BlindedKernel | null = selectedIndex >= 0 ? kernels[selectedIndex]! : (kernels[0] ?? null)

  const selectKernel = (kernelId: string, openMobileSheet = false) => {
    setSelectedId(kernelId)
    setInfoNotice(null)
    if (isMobile && openMobileSheet) setSheetOpen(true)
  }

  const moveKernel = (delta: -1 | 1) => {
    if (!kernels.length) return
    const nextIdx = (selectedIndex + delta + kernels.length) % kernels.length
    setSelectedId(kernels[nextIdx]!.id)
    setInfoNotice(null)
  }

  const markKernelDone = (kernel: BlindedKernel, note?: string) => {
    const nextDone = new Set(doneIds)
    nextDone.add(kernel.id)
    setDoneIds(nextDone)
    if (note) setInfoNotice(note)
    else setInfoNotice(null)

    const remaining = kernels.find((k) => !nextDone.has(k.id))
    if (remaining) {
      setSelectedId(remaining.id)
    } else {
      if (isMobile) setSheetOpen(false)
      if (assignment.kind === 'rating') {
        void qc.invalidateQueries({ queryKey: EVALUATOR_ASSIGNMENTS_QUERY_KEY })
      }
    }
  }

  const progressLabel = assignment.kind === 'adjudication' ? `${doneCount} of ${total} kernels decided` : `${doneCount} of ${total} kernels submitted`

  const panelContent = selectedKernel ? (
    assignment.kind === 'adjudication' ? (
      <AdjudicationKernelPanel
        assignmentId={task.assignment_id}
        kernel={selectedKernel}
        rgb={rgb}
        isDone={doneIds.has(selectedKernel.id)}
        canStep={kernels.length > 1}
        onPrev={() => moveKernel(-1)}
        onNext={() => moveKernel(1)}
        onProtocolBlocked={onProtocolBlocked}
        onDecided={() => markKernelDone(selectedKernel, `Adjudication saved for kernel #${selectedKernel.index}.`)}
      />
    ) : (
      <RatingKernelPanel
        assignmentId={task.assignment_id}
        kernel={selectedKernel}
        rgb={rgb}
        isDone={doneIds.has(selectedKernel.id)}
        hasNextPending={kernels.some((k) => !doneIds.has(k.id))}
        canStep={kernels.length > 1}
        onPrev={() => moveKernel(-1)}
        onNext={() => moveKernel(1)}
        onNextPending={() => {
          const next = kernels.find((k) => !doneIds.has(k.id))
          if (next) selectKernel(next.id)
        }}
        onProtocolBlocked={onProtocolBlocked}
        onCompleted={(conflict) => markKernelDone(selectedKernel, conflict ? `Kernel #${selectedKernel.index} was already submitted — marked done.` : undefined)}
      />
    )
  ) : (
    <EmptyState title="No reference kernels" body="No reference kernels have been registered for this image pair yet." />
  )

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={assignment.kind === 'adjudication' ? 'gold' : 'blue'}>{assignment.kind === 'adjudication' ? 'Adjudication' : 'Rating'}</Badge>
            <Badge tone="outline">Evaluator {task.evaluator_code}</Badge>
            <Badge tone="neutral">
              <EyeOff /> Blinded
            </Badge>
          </div>
          <div className="text-xs font-medium tabular-nums text-fg">{progressLabel}</div>
        </div>
        <Progress value={total > 0 ? (doneCount / total) * 100 : 0} className="mt-3" />
      </Card>

      {infoNotice && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="flex-1">{infoNotice}</p>
          <button type="button" className="text-fg-muted hover:text-fg" onClick={() => setInfoNotice(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      {allDone && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3 text-xs">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold">
                {assignment.kind === 'adjudication' ? `All ${total} kernels adjudicated in this session.` : `All ${total} kernels submitted — assignment complete.`}
              </p>
              <p className="mt-0.5 text-fg-muted">
                {assignment.kind === 'adjudication' ? 'You can review any kernel below or return to your open tasks.' : 'This assignment has left your open queue.'}
              </p>
            </div>
          </div>
          <Button size="sm" variant="primary" onClick={onBack}>
            Back to open tasks
          </Button>
        </div>
      )}

      <div className={cn('grid gap-4', !isMobile && 'sm:grid-cols-[minmax(0,1.35fr)_minmax(290px,1fr)] lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)]')}>
        {/* Left column: Image viewer + kernel picker */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-1.5">
              <Chip active={mode === 'rgb'} onClick={() => setMode('rgb')}>
                RGB
              </Chip>
              {task.nir_asset_url && (
                <Chip active={mode === 'nir'} onClick={() => setMode('nir')}>
                  850 nm NIR
                </Chip>
              )}
            </div>
            <span className="text-[11px] text-fg-muted">Tap any numbered kernel to inspect</span>
          </div>

          <div className="aspect-[4/3] w-full bg-forest">
            <BlindedImageViewer
              rgb={rgb}
              nirAssetUrl={task.nir_asset_url}
              mode={mode}
              kernels={kernels}
              selectedId={selectedKernel?.id ?? null}
              doneIds={doneIds}
              onSelect={(id) => selectKernel(id, true)}
            />
          </div>

          {kernels.length > 0 && (
            <div className="border-t border-border px-4 py-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-fg-muted">Reference kernels ({total})</span>
                <div className="flex items-center gap-3 text-[11px] text-fg-muted">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-warning" /> Pending
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-success" /> Done
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {kernels.map((k) => {
                  const isSel = selectedKernel?.id === k.id
                  const isDone = doneIds.has(k.id)
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => selectKernel(k.id, true)}
                      className={cn(
                        'inline-flex h-8 min-w-10 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium tabular-nums transition-colors',
                        isSel
                          ? 'border-primary bg-primary text-primary-fg'
                          : isDone
                            ? 'border-success/40 bg-success/10 text-success hover:bg-success/15'
                            : 'border-border bg-surface text-fg hover:bg-muted',
                      )}
                      aria-pressed={isSel}
                    >
                      {isDone && <CheckCircle2 className="size-3" />}#{k.index}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Right column on desktop / tablet */}
        {!isMobile && <Card className="h-fit p-4 sm:p-5">{panelContent}</Card>}
      </div>

      {/* Mobile bottom action bar + bottom sheet (< 640px, down to 360px) */}
      {isMobile && selectedKernel && (
        <>
          <Card className="p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Kernel #{selectedKernel.index}</p>
                <p className="text-xs text-fg-muted">{doneIds.has(selectedKernel.id) ? 'Completed' : 'Ready to assess'}</p>
              </div>
              <Button size="sm" variant="primary" onClick={() => setSheetOpen(true)}>
                {assignment.kind === 'adjudication' ? 'Adjudicate' : 'Judge kernel'}
              </Button>
            </div>
          </Card>

          <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={`Kernel #${selectedKernel.index}`} description={progressLabel}>
            {panelContent}
          </Sheet>
        </>
      )}
    </div>
  )
}

// ---------- Per-kernel rating panel ----------

function RatingKernelPanel({
  assignmentId,
  kernel,
  rgb,
  isDone,
  hasNextPending,
  canStep,
  onPrev,
  onNext,
  onNextPending,
  onProtocolBlocked,
  onCompleted,
}: {
  assignmentId: string
  kernel: BlindedKernel
  rgb: EvaluatorImageState
  isDone: boolean
  hasNextPending: boolean
  canStep: boolean
  onPrev: () => void
  onNext: () => void
  onNextPending: () => void
  onProtocolBlocked: () => void
  onCompleted: (wasConflict: boolean) => void
}) {
  const [choice, setChoice] = useState<EvaluatorJudgment | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  useEffect(() => {
    setChoice(null)
    setErrorText(null)
  }, [kernel.id])

  const mutation = useMutation({
    mutationFn: (judgment: EvaluatorJudgment) =>
      submitJudgment({
        assignment_id: assignmentId,
        reference_kernel_id: kernel.id,
        judgment,
      }),
    onSuccess: () => {
      setErrorText(null)
      setChoice(null)
      onCompleted(false)
    },
    onError: (err) => {
      if (isSubmissionConflict(err)) {
        // Server already has this kernel's submission: treat it as done rather than an error.
        setErrorText(null)
        setChoice(null)
        onCompleted(true)
        return
      }
      if (isProtocolNotApproved(err)) {
        onProtocolBlocked()
      }
      setErrorText(evaluationErrorMessage(err))
    },
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-lg">Kernel #{kernel.index}</h3>
          <Badge tone={isDone ? 'green' : 'gold'}>{isDone ? 'Submitted' : 'Pending'}</Badge>
        </div>
        {canStep && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={onPrev} aria-label="Previous kernel">
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" onClick={onNext} aria-label="Next kernel">
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>

      <BlindedKernelCrop kernel={kernel} rgbUrl={rgb.url} />

      {isDone ? (
        <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/10 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <CheckCircle2 className="size-4" />
            Kernel #{kernel.index} submitted
          </div>
          <p className="text-xs text-fg-muted">This judgment has been recorded and cannot be edited.</p>
          {hasNextPending && (
            <Button size="sm" variant="primary" className="w-full justify-center" onClick={onNextPending}>
              Next unsubmitted kernel
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2" role="radiogroup" aria-label={`Chalkiness judgment for kernel ${kernel.index}`}>
            {JUDGMENT_OPTIONS.map((opt) => {
              const active = choice === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setChoice(opt.value)
                    setErrorText(null)
                  }}
                  className={cn(
                    'flex w-full flex-col rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                    active ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-surface hover:bg-surface-2',
                  )}
                >
                  <span className="text-sm font-medium text-fg">{opt.label}</span>
                  <span className="mt-0.5 text-[11px] text-fg-muted">{opt.hint}</span>
                </button>
              )
            })}
          </div>

          {errorText && (
            <div role="alert" className="rounded-lg border border-danger/40 bg-[color-mix(in_oklab,var(--danger)_8%,var(--surface))] px-3 py-2.5 text-xs text-danger">
              {errorText}
            </div>
          )}

          <Button variant="primary" className="w-full justify-center" disabled={!choice || mutation.isPending} onClick={() => choice && mutation.mutate(choice)}>
            {mutation.isPending ? 'Submitting…' : `Submit kernel #${kernel.index}`}
          </Button>

          <p className="text-[11px] text-fg-muted">Chalk masks are not collected under the provisional protocol; only your kernel judgment is sent.</p>
        </div>
      )}
    </div>
  )
}

// ---------- Per-kernel adjudication panel ----------

function AdjudicationKernelPanel({
  assignmentId,
  kernel,
  rgb,
  isDone,
  canStep,
  onPrev,
  onNext,
  onProtocolBlocked,
  onDecided,
}: {
  assignmentId: string
  kernel: BlindedKernel
  rgb: EvaluatorImageState
  isDone: boolean
  canStep: boolean
  onPrev: () => void
  onNext: () => void
  onProtocolBlocked: () => void
  onDecided: () => void
}) {
  const [decision, setDecision] = useState<boolean | null>(null)
  const [notes, setNotes] = useState('')
  const [errorText, setErrorText] = useState<string | null>(null)
  const [needsReload, setNeedsReload] = useState(false)

  useEffect(() => {
    setDecision(null)
    setNotes('')
    setErrorText(null)
    setNeedsReload(false)
  }, [kernel.id])

  const adjQuery = useQuery({
    queryKey: ['evaluator-adjudication', assignmentId, kernel.id],
    queryFn: () => getAdjudicationTask(assignmentId, kernel.id),
  })

  const mutation = useMutation({
    mutationFn: () => {
      const inputs = adjQuery.data?.inputs ?? []
      return submitAdjudication({
        assignment_id: assignmentId,
        reference_kernel_id: kernel.id,
        submission_ids: inputs.map((i) => i.submission_id),
        adjudicated_is_chalky: Boolean(decision),
        notes,
      })
    },
    onSuccess: () => {
      setErrorText(null)
      setNeedsReload(false)
      setDecision(null)
      setNotes('')
      onDecided()
    },
    onError: (err) => {
      if (isProtocolNotApproved(err)) {
        onProtocolBlocked()
      }
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : ''
      setNeedsReload(code === 'invalid_adjudication_inputs' || code === 'adjudication_conflict')
      setErrorText(evaluationErrorMessage(err))
    },
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-lg">Kernel #{kernel.index}</h3>
          <Badge tone={isDone ? 'green' : 'gold'}>{isDone ? 'Decided' : 'Pending'}</Badge>
        </div>
        {canStep && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={onPrev} aria-label="Previous kernel">
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" onClick={onNext} aria-label="Next kernel">
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>

      <BlindedKernelCrop kernel={kernel} rgbUrl={rgb.url} />

      {adjQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : adjQuery.error ? (
        isInsufficientRaters(adjQuery.error) ? (
          <div className="rounded-lg border border-warning/40 bg-[color-mix(in_oklab,var(--warning)_10%,var(--surface))] p-3.5 text-xs">
            <p className="font-semibold">Waiting for primary ratings</p>
            <p className="mt-1 text-fg-muted">{evaluationErrorMessage(adjQuery.error)}</p>
          </div>
        ) : (
          <ErrorState title="Could not load ratings" body={evaluationErrorMessage(adjQuery.error)} onRetry={() => adjQuery.refetch()} />
        )
      ) : adjQuery.data ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-fg">Blinded primary ratings ({adjQuery.data.inputs.length})</p>
            <ul className="space-y-1.5">
              {adjQuery.data.inputs.map((inp, idx) => (
                <li key={inp.submission_id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-2/70 px-3 py-2 text-xs">
                  <span className="font-medium text-fg">Rating {idx + 1}</span>
                  <Badge tone={JUDGMENT_TONE[inp.judgment] ?? 'neutral'}>{JUDGMENT_LABEL[inp.judgment] ?? inp.judgment}</Badge>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-fg">Adjudicated decision</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={`Adjudication decision for kernel ${kernel.index}`}>
              <button
                type="button"
                role="radio"
                aria-checked={decision === true}
                onClick={() => {
                  setDecision(true)
                  setErrorText(null)
                }}
                className={cn(
                  'rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                  decision === true ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary' : 'border-border bg-surface text-fg hover:bg-surface-2',
                )}
              >
                Chalky
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={decision === false}
                onClick={() => {
                  setDecision(false)
                  setErrorText(null)
                }}
                className={cn(
                  'rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                  decision === false ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary' : 'border-border bg-surface text-fg hover:bg-surface-2',
                )}
              >
                Not chalky
              </button>
            </div>
          </div>

          <div>
            <Label htmlFor={`adj-notes-${kernel.id}`}>Notes (optional)</Label>
            <Textarea
              id={`adj-notes-${kernel.id}`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note explaining the final call…"
              className="min-h-20"
            />
          </div>

          {errorText && (
            <div role="alert" className="space-y-2 rounded-lg border border-danger/40 bg-[color-mix(in_oklab,var(--danger)_8%,var(--surface))] px-3 py-2.5 text-xs text-danger">
              <p>{errorText}</p>
              {needsReload && (
                <Button size="sm" variant="outline" onClick={() => adjQuery.refetch()}>
                  <RotateCw /> Reload ratings
                </Button>
              )}
            </div>
          )}

          <Button variant="primary" className="w-full justify-center" disabled={decision === null || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Saving…' : isDone ? `Update adjudication for #${kernel.index}` : `Submit adjudication for #${kernel.index}`}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
