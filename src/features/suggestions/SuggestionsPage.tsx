import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { describeError } from '@/lib/errors'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Wheat } from 'lucide-react'
import { createSuggestion, listSuggestions } from '@/api'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, FieldError, Input, Label, QueryError, Skeleton, Textarea } from '@/components/ui/primitives'
import { initials, timeAgo } from '@/lib/utils'

const schema = z.object({
  title: z.string().trim().min(3, 'Give your suggestion a short title').max(120),
  details: z.string().trim().min(10, 'Add a few more details (at least 10 characters)').max(2000),
})
type Values = z.infer<typeof schema>

export default function SuggestionsPage() {
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['suggestions'], queryFn: listSuggestions })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) })
  const create = useMutation({
    mutationFn: createSuggestion,
    onSuccess: () => {
      reset()
      qc.invalidateQueries({ queryKey: ['suggestions'] })
    },
  })

  return (
    <>
      <Topbar title="Suggestions" subtitle="Share ideas to improve the platform." />
      <PageBody>
        <div role="note" className="flex items-start gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-xs">
          <Badge tone="gold">Coming later</Badge>
          <p className="text-fg-muted">
            Suggestions are not connected to the server yet. You can try the page, but posts are kept only in this browser session and are not shared with the team.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.35fr] lg:items-start">
          <Card>
            <CardHeader title="New Suggestion" subtitle="Preview only — not saved to the server yet." />
            <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-4 px-4 pb-5 sm:px-5" noValidate>
              <div>
                <Label htmlFor="title">Title</Label>
                <Input id="title" placeholder="Short summary…" {...register('title')} />
                <FieldError>{errors.title?.message}</FieldError>
              </div>
              <div>
                <Label htmlFor="details">Details</Label>
                <Textarea id="details" placeholder="Describe your suggestion in more detail…" rows={6} {...register('details')} />
                <FieldError>{errors.details?.message}</FieldError>
              </div>
              <Button type="submit" size="sm" disabled={create.isPending}>
                {create.isPending ? 'Submitting…' : 'Submit'}
              </Button>
              {create.isSuccess && <p className="text-xs text-primary">Thanks! Your suggestion was posted.</p>}
              {create.isError && <FieldError>{describeError(create.error, 'suggestions').body}</FieldError>}
            </form>
          </Card>

          <Card>
            <CardHeader title="Suggestions feed" actions={<Badge tone="outline">{data?.length ?? 0} suggestions</Badge>} />
            <div className="space-y-3 px-4 pb-5 sm:px-5">
              {isLoading && Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-20" />)}
              {error && !data && <QueryError error={error} what="suggestions" onRetry={() => refetch()} />}
              {data?.length === 0 && (
                <div className="py-4 text-center">
                  <div className="flex h-40 items-center justify-center rounded-lg bg-surface-2">
                    <span className="flex size-16 items-center justify-center rounded-full bg-surface text-primary shadow-sm">
                      <Wheat className="size-7" />
                    </span>
                  </div>
                  <p className="mt-5 font-serif text-2xl">No suggestions yet</p>
                  <p className="mt-1 text-xs text-fg-muted">Be the first!</p>
                </div>
              )}
              {data?.map((s) => (
                <article key={s.id} className="rounded-lg border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-serif text-lg leading-tight">{s.title}</h3>
                      <p className="mt-1 text-xs whitespace-pre-line text-fg-muted">{s.details}</p>
                      <p className="mt-2 text-[11px] text-fg-muted">
                        {s.author} · {timeAgo(s.createdAt)}
                      </p>
                    </div>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold" title={s.author}>
                      {initials(s.author)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  )
}
