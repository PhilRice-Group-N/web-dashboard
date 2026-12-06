import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Badge, Card, CardHeader, Input, Label } from '@/components/ui/primitives'
import { ROLE_LABEL, useCurrentUser } from '@/auth'
import { initials } from '@/lib/utils'

/**
 * Read-only profile. Name and role come from the api-server (`GET /v1/auth/me`); only an admin can change them.
 * The email comes from the sign-in provider.
 */
export default function ProfilePage() {
  const user = useCurrentUser()!

  return (
    <>
      <Topbar title="Profile" subtitle="Your account details." />
      <PageBody className="max-w-3xl">
        <Card className="flex flex-wrap items-center gap-4 p-5">
          <span className="flex size-14 items-center justify-center rounded-full bg-forest font-serif text-lg text-forest-fg">{initials(user.displayName)}</span>
          <div className="min-w-0 flex-1">
            <div className="font-serif text-2xl">{user.displayName}</div>
            <div className="truncate text-xs text-fg-muted">{user.email}</div>
          </div>
          <Badge tone={user.role === 'admin' ? 'gold' : 'green'}>{ROLE_LABEL[user.role]}</Badge>
        </Card>

        <Card>
          <CardHeader title="Account details" subtitle="Managed by your GrainVision administrator." />
          <div className="grid gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5">
            <div>
              <Label htmlFor="name">Display name</Label>
              <Input id="name" value={user.displayName} disabled />
            </div>
            <div>
              <Label htmlFor="role">Role</Label>
              <Input id="role" value={ROLE_LABEL[user.role]} disabled />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="email">Sign-in email</Label>
              <Input id="email" value={user.email} disabled />
            </div>
            <p className="text-[11px] text-fg-muted sm:col-span-2">To change your name or role, contact an administrator.</p>
          </div>
        </Card>
      </PageBody>
    </>
  )
}
