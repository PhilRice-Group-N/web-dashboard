import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Dialog } from 'radix-ui'
import { Cpu, ScanLine, Search } from 'lucide-react'
import { devices, scans } from '@/mocks/seed'
import { GRADE_LABEL } from '@/lib/grading'
import { cultivarLabel } from '@/lib/cultivar'
import { fmtDateTime, shortId } from '@/lib/utils'

export function CommandSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return { devices: devices.slice(0, 4), scans: scans.slice(0, 5) }
    return {
      devices: devices.filter((d) => `${d.name} ${d.id} ${d.region}`.toLowerCase().includes(t)).slice(0, 5),
      scans: scans.filter((s) => `${s.id} ${s.operator} ${s.grade ?? ''} ${cultivarLabel(s.cultivar, '')}`.toLowerCase().includes(t)).slice(0, 8),
    }
  }, [q])

  const go = (fn: () => void) => {
    onOpenChange(false)
    setQ('')
    fn()
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-overlay fixed inset-0 z-50 bg-forest/40 backdrop-blur-[2px]" />
        <Dialog.Content className="anim-pop fixed top-[8vh] left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-2xl focus:outline-none">
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Dialog.Description className="sr-only">Search scans and devices</Dialog.Description>
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="size-4 text-fg-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search scans, devices, operators…"
              className="h-12 flex-1 bg-transparent text-sm outline-none"
            />
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {results.devices.length > 0 && <div className="eyebrow px-2 pt-2 pb-1">Devices</div>}
            {results.devices.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => go(() => navigate({ to: '/devices', search: { device: d.id } }))}
                className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
              >
                <Cpu className="size-4 text-fg-muted" />
                <span className="flex-1">{d.name}</span>
                <span className="text-xs text-fg-muted">{d.region}</span>
              </button>
            ))}
            {results.scans.length > 0 && <div className="eyebrow px-2 pt-3 pb-1">Scans</div>}
            {results.scans.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(() => navigate({ to: '/scans/$scanId', params: { scanId: s.id } }))}
                className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
              >
                <ScanLine className="size-4 text-fg-muted" />
                <span className="flex-1 truncate font-mono text-xs">{shortId(s.id, 12)}</span>
                <span className="text-xs text-fg-muted">{s.grade ? GRADE_LABEL[s.grade] : s.status}</span>
                <span className="hidden text-xs text-fg-muted sm:inline">{fmtDateTime(s.capturedAt)}</span>
              </button>
            ))}
            {!results.devices.length && !results.scans.length && <p className="p-6 text-center text-sm text-fg-muted">No matches for “{q}”.</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
