import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Plus } from 'lucide-react'
import {
  DISPLAY_NAME_MAX,
  HAL_MODES,
  HAL_MODE_LABEL,
  deviceErrorMessage,
  listCredentials,
  registerDevice,
  retireDevice,
  type DeviceCredential,
  type DeviceWire,
  type HalMode,
} from '@/api/devices'
import type { Device } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Badge, EmptyState, FieldError, Input, Label, QueryError, Select, Skeleton } from '@/components/ui/primitives'
import { Modal } from '@/components/ui/sheet'
import { fmtFull } from '@/lib/utils'

/** Admins only: register a device. The server issues no token; credentials come from the provisioning script. */
export function RegisterDeviceButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus /> Register device
      </Button>
      {/* Remount on each open so the form starts empty. */}
      {open && <RegisterDeviceModal onClose={() => setOpen(false)} />}
    </>
  )
}

function RegisterDeviceModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [profile, setProfile] = useState('raspberry-pi-5')
  const [mode, setMode] = useState<HalMode>('pi5_conveyor')
  const [touched, setTouched] = useState(false)
  const register = useMutation({
    mutationFn: () => registerDevice({ display_name: name, hardware_profile: profile, hal_mode: mode }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['devices'], exact: true }),
  })

  const problems = {
    name: !name.trim() ? 'Enter a display name.' : name.trim().length > DISPLAY_NAME_MAX ? `Use at most ${DISPLAY_NAME_MAX} characters.` : undefined,
    profile: !profile.trim() ? 'Enter the hardware profile.' : undefined,
  }
  const valid = !problems.name && !problems.profile

  if (register.data) return <Registered device={register.data} onClose={onClose} />

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Register device" description="Adds a capture device to the fleet. It appears as offline until it first signs in.">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setTouched(true)
          if (valid) register.mutate()
        }}
      >
        <div>
          <Label htmlFor="device-name">Display name</Label>
          <Input id="device-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. PhilRice Muñoz lab Pi" maxLength={DISPLAY_NAME_MAX + 10} />
          <FieldError>{touched ? problems.name : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="device-profile">Hardware profile</Label>
          <Input id="device-profile" value={profile} onChange={(e) => setProfile(e.target.value)} placeholder="e.g. raspberry-pi-5" />
          <FieldError>{touched ? problems.profile : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="device-mode">Hardware mode (HAL)</Label>
          <Select id="device-mode" value={mode} onChange={(e) => setMode(e.target.value as HalMode)}>
            {HAL_MODES.map((m) => (
              <option key={m} value={m}>
                {HAL_MODE_LABEL[m]}
              </option>
            ))}
          </Select>
        </div>
        {register.error && <p className="rounded-md bg-danger/10 p-2.5 text-xs text-danger">{deviceErrorMessage(register.error)}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={register.isPending}>
            {register.isPending ? 'Registering…' : 'Register device'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Registered({ device, onClose }: { device: DeviceWire; onClose: () => void }) {
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Device registered" description={`${device.display_name} is in the fleet.`}>
      <div className="space-y-3 text-xs">
        <div className="flex items-start gap-2 rounded-lg bg-surface-2 p-3">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <div className="eyebrow">Device ID</div>
            <div className="mt-0.5 font-mono text-[11px] break-all select-all">{device.id}</div>
          </div>
        </div>
        <p>The dashboard does not issue device credentials. A backend admin enrolls them on the server with the api-server’s provisioning script, using this device ID:</p>
        <pre className="overflow-x-auto rounded-md bg-surface-2 p-2.5 font-mono text-[11px]">
          python -m scripts.provision_device issue --device-id {device.id} --actor-user-id &lt;your user ID&gt;
        </pre>
        <p className="text-fg-muted">The device shows as offline until it signs in with that credential.</p>
        <div className="flex justify-end pt-1">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  )
}

/** Admins only: confirm, then retire. Retiring revokes the device's credentials and cannot be undone. */
export function RetireDeviceButton({ device }: { device: Device }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const retire = useMutation({
    mutationFn: () => retireDevice(device.id),
    onSuccess: () => {
      setOpen(false)
      void qc.invalidateQueries({ queryKey: ['devices'], exact: true })
      void qc.invalidateQueries({ queryKey: ['device-credentials', device.id] })
    },
  })
  return (
    <>
      <Button variant="outline" size="sm" className="text-danger" onClick={() => (retire.reset(), setOpen(true))}>
        Retire
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={`Retire ${device.name}?`} description="A retired device can no longer sign in or upload captures.">
        <div className="space-y-3 text-xs">
          <ul className="list-disc space-y-1 pl-4 text-fg-muted">
            <li>Every credential of this device is revoked.</li>
            <li>Its past sessions and results stay as they are.</li>
            <li>This cannot be undone. Register it again to bring the hardware back.</li>
          </ul>
          {retire.error && <p className="rounded-md bg-danger/10 p-2.5 text-danger">{deviceErrorMessage(retire.error)}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={retire.isPending} onClick={() => retire.mutate()}>
              {retire.isPending ? 'Retiring…' : 'Retire device'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

const credentialState = (c: DeviceCredential, now = Date.now()) =>
  c.revoked_at
    ? { label: 'Revoked', tone: 'red' as const }
    : c.expires_at && Date.parse(c.expires_at) <= now
      ? { label: 'Expired', tone: 'gold' as const }
      : { label: 'Valid', tone: 'green' as const }

const when = (iso: string | null, none: string) => (iso ? fmtFull(iso) : none)

/** Admins only: read-only credential metadata. Revocation waits until CORS allows DELETE (api-server#53). */
export function DeviceCredentials({ deviceId }: { deviceId: string }) {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['device-credentials', deviceId], queryFn: () => listCredentials(deviceId) })
  return (
    <div className="rounded-lg bg-surface-2 p-4">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">Credentials</div>
        <Badge tone="outline">Admins only</Badge>
      </div>
      <p className="mb-3 text-[11px] text-fg-muted">Read-only. Credentials are issued with the api-server’s provisioning script; revoking them from the dashboard comes later.</p>
      {isLoading ? (
        <Skeleton className="h-20" />
      ) : error && !data ? (
        <QueryError error={error} what="this device’s credentials" onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState className="bg-surface" title="No credentials yet" body="Enroll one with the provisioning script so the device can sign in." />
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-2 sm:hidden">
            {data.map((c) => {
              const s = credentialState(c)
              return (
                <li key={c.id} className="rounded-md bg-surface p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-fg-muted">{c.id.slice(0, 8)}</span>
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </div>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    <dt className="text-fg-muted">Created</dt>
                    <dd>{fmtFull(c.created_at)}</dd>
                    <dt className="text-fg-muted">Expires</dt>
                    <dd>{when(c.expires_at, 'Never')}</dd>
                    <dt className="text-fg-muted">Revoked</dt>
                    <dd>{when(c.revoked_at, '—')}</dd>
                  </dl>
                </li>
              )
            })}
          </ul>
          {/* Wider screens: table */}
          <div className="hidden overflow-x-auto rounded-md bg-surface sm:block">
            <table className="w-full text-xs">
              <thead>
                <tr className="eyebrow border-b border-border text-left">
                  {['Credential', 'Created', 'Expires', 'Revoked', 'State'].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((c) => {
                  const s = credentialState(c)
                  return (
                    <tr key={c.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-2.5 font-mono text-[11px] text-fg-muted">{c.id.slice(0, 8)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{fmtFull(c.created_at)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{when(c.expires_at, 'Never')}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{when(c.revoked_at, '—')}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={s.tone}>{s.label}</Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
