import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import { captureErrorMessage, createCultivar, listAllCultivars, type Cultivar } from '@/api/capture'
import { useCurrentUser } from '@/auth'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, Select } from '@/components/ui/primitives'
import { Modal } from '@/components/ui/sheet'
import { cultivarLabel } from '@/lib/cultivar'

/** NSIC codes are matched exactly by the server, so trim and collapse spaces before saving. */
export const normalizeNsic = (code: string) => code.trim().replace(/\s+/g, ' ')

/**
 * Cultivar picker backed by GET /v1/cultivars. Admins and researchers also get "Add cultivar"
 * (POST /v1/cultivars); operators can only pick.
 */
export function CultivarSelect({
  value,
  onChange,
  id,
  disabled,
  placeholder = 'Choose a cultivar',
}: {
  value: string
  onChange: (cultivarId: string, cultivar: Cultivar | null) => void
  id?: string
  disabled?: boolean
  placeholder?: string
}) {
  const user = useCurrentUser()
  const canAdd = user?.role === 'admin' || user?.role === 'researcher'
  const { data: cultivars, isLoading, isError, refetch } = useQuery({ queryKey: ['cultivars'], queryFn: listAllCultivars })
  const [adding, setAdding] = useState(false)

  return (
    <div className="flex gap-2">
      <Select
        id={id}
        value={value}
        disabled={disabled || isLoading}
        onChange={(e) => onChange(e.target.value, cultivars?.find((c) => c.cultivar_id === e.target.value) ?? null)}
        className="min-w-0 flex-1"
        aria-label="Cultivar"
      >
        <option value="">{isLoading ? 'Loading cultivars…' : isError ? 'Could not load cultivars' : placeholder}</option>
        {cultivars?.map((c) => (
          <option key={c.cultivar_id} value={c.cultivar_id}>
            {cultivarLabel(c)}
          </option>
        ))}
      </Select>
      {isError && (
        <Button variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      )}
      {canAdd && !isError && (
        <Button variant="outline" onClick={() => setAdding(true)} disabled={disabled} aria-label="Add cultivar" title="Add cultivar">
          <Plus /> <span className="hidden sm:inline">Add</span>
        </Button>
      )}
      <AddCultivarModal open={adding} onOpenChange={setAdding} onCreated={(c) => onChange(c.cultivar_id, c)} />
    </div>
  )
}

function AddCultivarModal({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (c: Cultivar) => void }) {
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [grainType, setGrainType] = useState('')
  const [touched, setTouched] = useState(false)

  const create = useMutation({
    mutationFn: () => createCultivar({ nsic_code: normalizeNsic(code), common_name: name.trim() || null, grain_type: grainType.trim() || null }),
    onSuccess: async (c) => {
      await qc.invalidateQueries({ queryKey: ['cultivars'] })
      onCreated(c)
      close(false)
    },
    onError: () => qc.invalidateQueries({ queryKey: ['cultivars'] }),
  })

  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setCode('')
      setName('')
      setGrainType('')
      setTouched(false)
      create.reset()
    }
  }

  const codeMissing = !normalizeNsic(code)

  return (
    <Modal open={open} onOpenChange={close} title="Add cultivar" description="Cultivars are shared by everyone. The NSIC code must be unique.">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setTouched(true)
          if (!codeMissing) create.mutate()
        }}
      >
        <div>
          <Label htmlFor="cultivar-code">NSIC code</Label>
          <Input id="cultivar-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. NSIC Rc 222" autoFocus />
          <FieldError>{touched && codeMissing ? 'Enter the NSIC code.' : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="cultivar-name">Common name (optional)</Label>
          <Input id="cultivar-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tubigan 18" />
        </div>
        <div>
          <Label htmlFor="cultivar-grain">Grain type (optional)</Label>
          <Input id="cultivar-grain" value={grainType} onChange={(e) => setGrainType(e.target.value)} placeholder="e.g. long grain" />
        </div>
        {create.isError && <p className="rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">{captureErrorMessage(create.error)}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" />} Add cultivar
          </Button>
        </div>
      </form>
    </Modal>
  )
}
