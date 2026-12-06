import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Clock, Loader2, ServerCrash, ShieldOff } from 'lucide-react'
import { homeFor, resolveSession, signOut, useSession } from '@/auth'
import { Button } from '@/components/ui/button'
import { AuthBrand, AuthLayout } from './AuthLayout'

/**
 * Shown when someone is signed in but can't use the dashboard:
 * awaiting approval (403 account_not_provisioned), deactivated (403 account_inactive) or server unavailable (503).
 * Pending and deactivated look deliberately generic so nothing about other accounts can be inferred.
 */
export default function AccountStatusPage() {
  const state = useSession((s) => s.state)
  const navigate = useNavigate()
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    if (state.status === 'active') navigate({ to: homeFor(state.user.role) })
    else if (state.status === 'signed_out') navigate({ to: '/login' })
  }, [state, navigate])

  const recheck = async () => {
    setChecking(true)
    await resolveSession()
    setChecking(false)
  }
  const leave = async () => {
    await signOut()
    navigate({ to: '/login' })
  }

  const view =
    state.status === 'pending'
      ? {
          icon: <Clock className="size-5" />,
          title: 'Awaiting approval',
          body: 'Your account has been created. An administrator needs to approve it and assign your role before you can see GrainVision data. Check back later, or ask your administrator.',
          action: 'Check again',
        }
      : state.status === 'inactive'
        ? {
            icon: <ShieldOff className="size-5" />,
            title: 'Account deactivated',
            body: 'This account can no longer access GrainVision. If you think this is a mistake, contact your administrator.',
            action: null,
          }
        : state.status === 'unavailable'
          ? {
              icon: <ServerCrash className="size-5" />,
              title: 'Can’t reach GrainVision',
              body: `${state.message} Your account is fine; try again in a moment.`,
              action: 'Try again',
            }
          : null

  return (
    <AuthLayout
      aside={
        <>
          <AuthBrand />
          <div className="lg:mt-10">
            <h1 className="font-serif text-4xl leading-none sm:text-5xl">Your account</h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-forest-fg/75">
              New accounts are approved by a GrainVision administrator, who also assigns each person’s role.
            </p>
          </div>
        </>
      }
    >
      {!view ? (
        <div className="flex justify-center py-8 text-fg-muted">
          <Loader2 className="size-5 animate-spin" aria-label="Loading" />
        </div>
      ) : (
        <div role="status">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-fg-muted">{view.icon}</span>
          <h2 className="mt-4 font-serif text-2xl">{view.title}</h2>
          {'email' in state && state.email && <p className="mt-1 truncate text-xs font-medium">{state.email}</p>}
          <p className="mt-3 text-sm leading-relaxed text-fg-muted">{view.body}</p>
          <div className="mt-6 flex flex-col gap-2">
            {view.action && (
              <Button onClick={recheck} disabled={checking}>
                {checking ? 'Checking…' : view.action}
              </Button>
            )}
            <Button variant="outline" onClick={leave}>
              Sign out
            </Button>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}
