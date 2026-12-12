import { useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CheckCircle2, Info, Pencil, UserCheck, UserX } from 'lucide-react'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { Badge, Card, EmptyState, FieldError, Input, Label, QueryError, Select, Skeleton, Tabs } from '@/components/ui/primitives'
import { resolveSession, ROLE_LABEL, ROLES, useCurrentUser, type Role } from '@/auth'
import { ApiError } from '@/api/http'
import { approveAccount, listPendingAccounts, listUsers, updateUser, userErrorMessage, type Page, type PendingAccount, type UserFilters, type UserRecord } from '@/api/users'
import { cn, fmtDateTime, initials, timeAgo } from '@/lib/utils'

type Tab = 'pending' | 'all'
type Notice = { tone: 'ok' | 'error'; text: string } | null

const ROLE_HELP: Record<Role, string> = {
  admin: 'Everything, including approving sign-ups and managing users.',
  researcher: 'Results, devices, analytics and test grading.',
  operator: 'Results, devices, analytics and test grading on the devices they run.',
  evaluator: 'Only their blind evaluation tasks — never AI results.',
}

const PROVIDER_LABEL: Record<string, string> = { email: 'Email', google: 'Google' }

/** A readable default display name from an email: "maria.santos@x" → "Maria Santos". */
const nameFromEmail = (email: string) =>
  (email.split('@')[0] ?? '')
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ')

const flat = <T,>(d: InfiniteData<Page<T>> | undefined) => d?.pages.flatMap((p) => p.items) ?? []

/**
 * Admin user management (api-server M1 identity): approve pending sign-ups and manage existing users.
 * Approval links the sign-up's provider identity to a new GrainVision account with a role (`POST /v1/users`).
 * There is no "deny" yet (ADR7-4 Option A): unapproved sign-ups simply stay pending.
 */
export default function UsersPage() {
  const search = useSearch({ from: '/app/users' })
  const navigate = useNavigate({ from: '/users' })
  const tab: Tab = search.tab ?? 'pending'
  const [notice, setNotice] = useState<Notice>(null)

  const pending = usePendingAccounts()
  const pendingCount = flat(pending.data).length
  const pendingMore = !!pending.data?.pages.at(-1)?.next_after

  return (
    <>
      <Topbar title="Users" subtitle="Approve sign-ups and manage who can use GrainVision." />
      <PageBody>
        {notice && (
          <div
            role="status"
            className={cn(
              'flex items-start gap-2 rounded-lg border px-4 py-3 text-xs',
              notice.tone === 'ok' ? 'border-primary/30 bg-primary/10' : 'border-danger/40 bg-[color-mix(in_oklab,var(--danger)_8%,var(--surface))]',
            )}
          >
            {notice.tone === 'ok' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /> : <Info className="mt-0.5 size-4 shrink-0 text-danger" />}
            <p className="flex-1">{notice.text}</p>
            <button type="button" className="text-fg-muted hover:text-fg" onClick={() => setNotice(null)} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        <Card>
          <div className="border-b border-border px-4 pt-3 sm:px-5">
            <Tabs
              value={tab}
              onChange={(t) => (setNotice(null), navigate({ search: { tab: t } }))}
              items={[
                {
                  value: 'pending',
                  label: (
                    <span className="flex items-center gap-1.5">
                      Pending sign-ups
                      {pendingCount > 0 && <Badge tone="gold">{pendingMore ? `${pendingCount}+` : pendingCount}</Badge>}
                    </span>
                  ),
                },
                { value: 'all', label: 'All users' },
              ]}
            />
          </div>
          {tab === 'pending' ? <PendingTab query={pending} onNotice={setNotice} /> : <AllUsersTab onNotice={setNotice} />}
        </Card>
      </PageBody>
    </>
  )
}

// ---------- Pending sign-ups ----------

function usePendingAccounts() {
  return useInfiniteQuery({
    queryKey: ['pending-accounts', 'list'],
    queryFn: ({ pageParam }) => listPendingAccounts(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last: Page<PendingAccount>) => last.next_after,
  })
}

function PendingTab({ query, onNotice }: { query: ReturnType<typeof usePendingAccounts>; onNotice: (n: Notice) => void }) {
  const [approving, setApproving] = useState<PendingAccount | null>(null)
  const rows = flat(query.data)

  return (
    <div className="space-y-3 p-4 sm:p-5">
      <p className="flex items-start gap-2 text-xs text-fg-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-gold" />
        People who signed up and confirmed their email. Approving creates their GrainVision account with the role you choose. There is no reject option yet — leave a request here
        if you don’t recognise it.
      </p>

      {query.isLoading ? (
        Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-14" />)
      ) : query.error && !rows.length ? (
        <QueryError error={query.error} what="pending sign-ups" onRetry={() => query.refetch()} />
      ) : !rows.length ? (
        <EmptyState icon={<UserCheck className="size-5" />} title="No one is waiting for approval" body="New sign-ups appear here after they confirm their email." />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((p) => (
            <li key={p.auth_user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{p.email}</p>
                <p className="text-[11px] text-fg-muted">
                  Signed up {timeAgo(p.created_at)} · {fmtDateTime(p.created_at)}
                </p>
              </div>
              <Badge tone="outline">{PROVIDER_LABEL[p.provider] ?? p.provider}</Badge>
              <Button size="sm" onClick={() => (onNotice(null), setApproving(p))}>
                <UserCheck /> Approve
              </Button>
            </li>
          ))}
        </ul>
      )}
      <LoadMore query={query} />
      <ApproveSheet account={approving} onClose={() => setApproving(null)} onNotice={onNotice} />
    </div>
  )
}

function ApproveSheet({ account, onClose, onNotice }: { account: PendingAccount | null; onClose: () => void; onNotice: (n: Notice) => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role | ''>('')
  const [error, setError] = useState<string | null>(null)
  const [forId, setForId] = useState<string | null>(null)

  // Reset the form whenever a different sign-up is opened.
  if (account && account.auth_user_id !== forId) {
    setForId(account.auth_user_id)
    setName(nameFromEmail(account.email))
    setRole('')
    setError(null)
  }

  const approve = useMutation({
    mutationFn: approveAccount,
    onSuccess: (u) => {
      void qc.invalidateQueries({ queryKey: ['pending-accounts'] })
      void qc.invalidateQueries({ queryKey: ['users'] })
      onNotice({ tone: 'ok', text: `${u.display_name} was approved as ${ROLE_LABEL[u.role]}. They can sign in now.` })
      onClose()
    },
    onError: (e) => {
      // Already linked (approved elsewhere) or vanished: the lists are stale, so refresh them.
      if (e instanceof ApiError && (e.code === 'account_already_exists' || e.code === 'not_found')) {
        void qc.invalidateQueries({ queryKey: ['pending-accounts'] })
        void qc.invalidateQueries({ queryKey: ['users'] })
      }
      setError(userErrorMessage(e))
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!account) return
    const n = name.trim()
    if (!n) return setError('Enter a display name.')
    if (n.length > 120) return setError('Keep the display name under 120 characters.')
    if (!role) return setError('Choose a role.')
    setError(null)
    approve.mutate({ auth_user_id: account.auth_user_id, expected_email: account.email, display_name: n, role })
  }

  return (
    <Sheet
      open={!!account}
      onOpenChange={(o) => !o && !approve.isPending && onClose()}
      title="Approve sign-up"
      description={account?.email}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={approve.isPending}>
            Cancel
          </Button>
          <Button size="sm" type="submit" form="approve-form" disabled={approve.isPending}>
            {approve.isPending ? 'Approving…' : 'Approve'}
          </Button>
        </div>
      }
    >
      <form id="approve-form" onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="approve-name">Display name</Label>
          <Input id="approve-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          <p className="mt-1 text-[11px] text-fg-muted">Shown across the dashboard. They can’t change it themselves.</p>
        </div>
        <RolePicker value={role} onChange={setRole} />
        {error && <FieldError>{error}</FieldError>}
      </form>
    </Sheet>
  )
}

function RolePicker({ value, onChange, disabled }: { value: Role | ''; onChange: (r: Role) => void; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-xs font-medium">Role</legend>
      <div className="space-y-2">
        {ROLES.map((r) => (
          <label
            key={r}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-xs transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/5',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <input type="radio" name="role" className="mt-0.5 accent-[var(--primary)]" checked={value === r} onChange={() => onChange(r)} />
            <span>
              <span className="block font-medium">{ROLE_LABEL[r]}</span>
              <span className="text-fg-muted">{ROLE_HELP[r]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// ---------- All users ----------

function AllUsersTab({ onNotice }: { onNotice: (n: Notice) => void }) {
  const me = useCurrentUser()
  const [role, setRole] = useState<Role | ''>('')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [editing, setEditing] = useState<UserRecord | null>(null)
  const filters: UserFilters = { role: role || undefined, is_active: status === 'all' ? undefined : status === 'active' }

  const query = useInfiniteQuery({
    queryKey: ['users', filters],
    queryFn: ({ pageParam }) => listUsers(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_after,
  })
  const rows = flat(query.data)

  return (
    <div className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap gap-2">
        <label className="flex items-center gap-2 text-xs">
          <span className="text-fg-muted">Role</span>
          <Select value={role} onChange={(e) => setRole(e.target.value as Role | '')} className="w-40 text-xs">
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex items-center gap-2 text-xs">
          <span className="text-fg-muted">Status</span>
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-40 text-xs">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Deactivated</option>
          </Select>
        </label>
      </div>

      {query.isLoading ? (
        Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12" />)
      ) : query.error && !rows.length ? (
        <QueryError error={query.error} what="users" onRetry={() => query.refetch()} />
      ) : !rows.length ? (
        <EmptyState title="No users match" body="Change the role or status filter." />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-2 text-left">
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Role</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Added</th>
                  <th className="px-3 py-2 font-medium">Deactivated</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">
                      <NameCell user={u} isMe={u.id === me?.id} />
                    </td>
                    <td className="px-3 py-2">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge active={u.is_active} />
                    </td>
                    <td className="px-3 py-2 text-fg-muted">{fmtDateTime(u.created_at)}</td>
                    <td className="px-3 py-2 text-fg-muted">{u.deactivated_at ? fmtDateTime(u.deactivated_at) : '—'}</td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="outline" onClick={() => (onNotice(null), setEditing(u))} aria-label={`Edit ${u.display_name}`}>
                        <Pencil /> Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Phone cards */}
          <ul className="space-y-2 md:hidden">
            {rows.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0 flex-1">
                  <NameCell user={u} isMe={u.id === me?.id} />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <RoleBadge role={u.role} />
                    <StatusBadge active={u.is_active} />
                  </div>
                </div>
                <Button size="icon" variant="outline" onClick={() => (onNotice(null), setEditing(u))} aria-label={`Edit ${u.display_name}`}>
                  <Pencil />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <LoadMore query={query} />
      <EditUserSheet user={editing} isMe={!!editing && editing.id === me?.id} onClose={() => setEditing(null)} onNotice={onNotice} />
    </div>
  )
}

function NameCell({ user, isMe }: { user: UserRecord; isMe: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-forest text-[10px] font-semibold text-forest-fg">{initials(user.display_name)}</span>
      <span className="truncate font-medium">{user.display_name}</span>
      {isMe && <Badge tone="outline">You</Badge>}
    </span>
  )
}

const RoleBadge = ({ role }: { role: Role }) => <Badge tone={role === 'admin' ? 'gold' : role === 'evaluator' ? 'blue' : 'green'}>{ROLE_LABEL[role]}</Badge>
const StatusBadge = ({ active }: { active: boolean }) => (
  <Badge tone={active ? 'green' : 'neutral'} dot>
    {active ? 'Active' : 'Deactivated'}
  </Badge>
)

function EditUserSheet({ user, isMe, onClose, onNotice }: { user: UserRecord | null; isMe: boolean; onClose: () => void; onNotice: (n: Notice) => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role | ''>('')
  const [confirmToggle, setConfirmToggle] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [forKey, setForKey] = useState<string | null>(null)

  // Reset when another user (or a newer version of the same user) is opened.
  const key = user ? `${user.id}:${user.version}` : null
  if (user && key !== forKey) {
    setForKey(key)
    setName(user.display_name)
    setRole(user.role)
    setConfirmToggle(false)
    setError(null)
  }

  const save = useMutation({
    mutationFn: (patch: Parameters<typeof updateUser>[1]) => updateUser(user!.id, patch),
    onSuccess: (u, patch) => {
      void qc.invalidateQueries({ queryKey: ['users'] })
      // The sidebar and top bar show the name from /v1/auth/me; re-read it after editing your own account.
      if (isMe) void resolveSession(true)
      const what = patch.is_active === false ? 'deactivated' : patch.is_active === true ? 'reactivated' : 'updated'
      onNotice({ tone: 'ok', text: `${u.display_name} was ${what}.` })
      onClose()
    },
    onError: (e) => {
      // Someone else changed or removed the user: refresh and close, the page banner explains.
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'not_found')) {
        void qc.invalidateQueries({ queryKey: ['users'] })
        onNotice({ tone: 'error', text: userErrorMessage(e) })
        onClose()
        return
      }
      setError(userErrorMessage(e))
    },
  })

  if (!user) return null

  const trimmed = name.trim()
  const changes = {
    ...(trimmed !== user.display_name ? { display_name: trimmed } : {}),
    ...(role && role !== user.role ? { role } : {}),
  }
  const dirty = Object.keys(changes).length > 0

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!trimmed) return setError('Enter a display name.')
    if (trimmed.length > 120) return setError('Keep the display name under 120 characters.')
    if (!dirty) return onClose()
    setError(null)
    save.mutate({ expected_version: user.version, ...changes })
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && !save.isPending && onClose()}
      title="Edit user"
      description={user.display_name}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button size="sm" type="submit" form="edit-user-form" disabled={save.isPending || !dirty}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form id="edit-user-form" onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <Label htmlFor="edit-name">Display name</Label>
          <Input id="edit-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <RolePicker value={role} onChange={setRole} disabled={isMe} />
          {isMe && <p className="mt-2 text-[11px] text-fg-muted">You can’t change your own role. Ask another admin.</p>}
        </div>

        <div className="rounded-lg border border-border p-3">
          <p className="text-xs font-medium">{user.is_active ? 'Deactivate account' : 'Reactivate account'}</p>
          <p className="mt-1 text-[11px] text-fg-muted">
            {user.is_active
              ? 'They will be signed out of GrainVision and see “Account deactivated”. Their past results stay.'
              : `Deactivated ${user.deactivated_at ? fmtDateTime(user.deactivated_at) : ''}. Reactivating restores access with their current role.`}
          </p>
          {isMe ? (
            <p className="mt-2 text-[11px] text-fg-muted">You can’t deactivate your own account.</p>
          ) : dirty ? (
            // Deactivating sends only the status, so unsaved name/role edits would be lost.
            <p className="mt-2 text-[11px] text-fg-muted">Save or undo your name and role changes first.</p>
          ) : !confirmToggle ? (
            <Button size="sm" variant={user.is_active ? 'outline' : 'secondary'} className="mt-3" onClick={() => setConfirmToggle(true)} disabled={save.isPending}>
              {user.is_active ? <UserX /> : <UserCheck />} {user.is_active ? 'Deactivate…' : 'Reactivate…'}
            </Button>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px]">{user.is_active ? `Deactivate ${user.display_name}?` : `Reactivate ${user.display_name}?`}</span>
              <Button
                size="sm"
                variant={user.is_active ? 'danger' : 'primary'}
                disabled={save.isPending}
                onClick={() => save.mutate({ expected_version: user.version, is_active: !user.is_active })}
              >
                {user.is_active ? 'Yes, deactivate' : 'Yes, reactivate'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmToggle(false)} disabled={save.isPending}>
                Cancel
              </Button>
            </div>
          )}
        </div>
        {error && <FieldError>{error}</FieldError>}
      </form>
    </Sheet>
  )
}

// ---------- Shared ----------

function LoadMore({ query }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown; error: unknown; data?: unknown } }) {
  if (!query.hasNextPage && !(query.error && query.data)) return null
  return (
    <div className="flex flex-col items-center gap-2 pt-1">
      {query.error && query.data ? <p className="text-[11px] text-danger">{userErrorMessage(query.error)}</p> : null}
      {query.hasNextPage && (
        <Button size="sm" variant="outline" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </div>
  )
}
