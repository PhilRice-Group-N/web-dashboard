import { useQuery } from '@tanstack/react-query'
import { getHealth, USE_MOCKS } from '@/api'
import { DATA_SOURCES, IS_MOCK_AUTH } from '@/api/http'
import { cn } from '@/lib/utils'

/**
 * Small "API" pill in the top bar showing whether the api-server answers /v1/health.
 * Shown in development, or in any build that has mocks switched off. Polls every 30 s. The tooltip lists which
 * areas use the real server and which still use demo data.
 */
export function BackendStatus() {
  const enabled = !IS_MOCK_AUTH && (import.meta.env.DEV || !USE_MOCKS)
  const { data, isError, isPending } = useQuery({ queryKey: ['health'], queryFn: getHealth, enabled, refetchInterval: 30_000, retry: false })
  if (!enabled) return null

  const state = isPending ? 'checking' : isError ? 'offline' : data.status === 'ok' && data.alembic_up_to_date ? 'ok' : 'degraded'
  const label = { checking: 'Checking…', offline: 'Offline', degraded: 'Degraded', ok: 'Connected' }[state]
  const detail = isError
    ? 'api-server not reachable. Start it on port 8000 (see .env.example).'
    : data
      ? `api-server v${data.app_version} · database ${data.database_reachable ? 'reachable' : 'unreachable'} · migrations ${data.alembic_up_to_date ? 'up to date' : 'behind'}`
      : 'Checking api-server…'

  const live = DATA_SOURCES.filter((d) => d.live).map((d) => d.area)
  const demo = DATA_SOURCES.filter((d) => !d.live).map((d) => d.area)

  return (
    <span
      className="hidden h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[11px] text-fg-muted lg:flex"
      title={`${detail}

Real server: ${live.length ? live.join(', ') : 'nothing yet (mocks are on)'}
Demo data: ${demo.join(', ')}`}
      role="status"
    >
      <span
        className={cn(
          'size-2 rounded-full',
          state === 'ok' && 'bg-success',
          state === 'degraded' && 'bg-warning',
          state === 'offline' && 'bg-danger',
          state === 'checking' && 'animate-pulse bg-fg-muted',
        )}
      />
      API {label}
      <span className="rounded bg-muted px-1 text-[10px] font-semibold uppercase">{USE_MOCKS ? 'mock' : 'partly demo'}</span>
    </span>
  )
}
