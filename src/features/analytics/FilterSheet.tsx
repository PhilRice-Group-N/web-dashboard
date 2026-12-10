import { useEffect, useState } from 'react'
import type { Device } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Chip, Input, Label, Select } from '@/components/ui/primitives'
import { Sheet } from '@/components/ui/sheet'
import { GRADES, GRADE_LABEL, type Grade } from '@/lib/grading'
import { defaultFilters, useAnalytics } from './store'

export function FilterSheet({ open, onOpenChange, devices }: { open: boolean; onOpenChange: (o: boolean) => void; devices: Device[] }) {
  const { filters, setFilters } = useAnalytics()
  const [draft, setDraft] = useState(filters)
  useEffect(() => {
    if (open) setDraft(filters)
  }, [open, filters])

  const toggleGrade = (g: Grade) => {
    const cur = draft.grades === 'all' ? [] : draft.grades
    const next = cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]
    setDraft({ ...draft, grades: next.length ? next : 'all' })
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Filter analytics"
      description="Choose the dates, stations and grades the charts include."
      footer={
        <div className="space-y-2">
          <Button
            caps
            className="w-full"
            onClick={() => {
              setFilters(draft)
              onOpenChange(false)
            }}
            disabled={draft.from > draft.to}
          >
            Apply filters
          </Button>
          <Button caps variant="outline" className="w-full" onClick={() => setDraft(defaultFilters())}>
            Reset to defaults
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="from">Start date</Label>
          <Input id="from" type="date" value={draft.from} max={draft.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="to">End date</Label>
          <Input id="to" type="date" value={draft.to} min={draft.from} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
          {draft.from > draft.to && <p className="mt-1 text-xs text-danger">End date must be after the start date.</p>}
        </div>
        <div>
          <Label htmlFor="station">Station</Label>
          <Select id="station" value={draft.station} onChange={(e) => setDraft({ ...draft, station: e.target.value })}>
            <option value="all">All stations</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Grade focus</Label>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={draft.grades === 'all'} onClick={() => setDraft({ ...draft, grades: 'all' })}>
              All
            </Chip>
            {GRADES.map((g) => (
              <Chip key={g} active={draft.grades !== 'all' && draft.grades.includes(g)} onClick={() => toggleGrade(g)}>
                {GRADE_LABEL[g]}
              </Chip>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
