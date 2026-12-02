import { useState } from 'react'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, FieldError, Input, Label } from '@/components/ui/primitives'
import { initials } from '@/lib/utils'
import { useAuth } from '@/store'

export default function ProfilePage() {
  const user = useAuth((s) => s.user)!
  const setUser = useAuth((s) => s.setUser)
  const [first, setFirst] = useState(user.firstName)
  const [last, setLast] = useState(user.lastName)
  const [saved, setSaved] = useState(false)
  const full = `${user.firstName} ${user.lastName}`.trim()
  const dirty = first.trim() !== user.firstName || last.trim() !== user.lastName
  const invalid = !first.trim()

  return (
    <>
      <Topbar title="Profile" subtitle="Your account details." />
      <PageBody className="max-w-3xl">
        <Card className="flex flex-wrap items-center gap-4 p-5">
          <span className="flex size-14 items-center justify-center rounded-full bg-forest font-serif text-lg text-forest-fg">{initials(full)}</span>
          <div className="min-w-0 flex-1">
            <div className="font-serif text-2xl">{full}</div>
            <div className="truncate text-xs text-fg-muted">{user.email}</div>
          </div>
          <Badge tone={user.role === 'superadmin' ? 'gold' : 'green'} className="capitalize">
            {user.role}
          </Badge>
        </Card>

        <Card>
          <CardHeader title="Personal details" subtitle="Your name appears on grain corrections and suggestions." />
          <form
            className="grid gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5"
            onSubmit={(e) => {
              e.preventDefault()
              if (invalid) return
              setUser({ ...user, firstName: first.trim(), lastName: last.trim() })
              setSaved(true)
            }}
          >
            <div>
              <Label htmlFor="first">First name</Label>
              <Input id="first" autoComplete="given-name" value={first} onChange={(e) => (setFirst(e.target.value), setSaved(false))} />
              <FieldError>{invalid ? 'Required' : undefined}</FieldError>
            </div>
            <div>
              <Label htmlFor="last">Last name</Label>
              <Input id="last" autoComplete="family-name" value={last} onChange={(e) => (setLast(e.target.value), setSaved(false))} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={user.email} disabled />
              <p className="mt-1 text-[11px] text-fg-muted">Contact an administrator to change your sign-in email.</p>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Button type="submit" size="sm" disabled={!dirty || invalid}>
                Save changes
              </Button>
              {saved && <span className="text-xs text-primary">Saved.</span>}
            </div>
          </form>
        </Card>
      </PageBody>
    </>
  )
}
