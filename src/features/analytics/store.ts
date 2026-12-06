import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { METRICS, type Aggregation, type Granularity, type MetricKey } from '@/api'
import type { AnalyticsFilters } from '@/api/types'

export type ChartType = 'line' | 'bar' | 'area' | 'donut' | 'composed'

export interface CustomChart {
  id: string
  primary: MetricKey
  secondary: MetricKey | null
  type: ChartType
  granularity: Granularity
  aggregation: Aggregation
}

export interface Preset {
  name: string
  filters: Omit<AnalyticsFilters, 'region'>
  charts: CustomChart[]
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
export const defaultFilters = (): Omit<AnalyticsFilters, 'region'> => ({
  from: iso(new Date(Date.now() - 30 * 86_400_000)),
  to: iso(new Date()),
  station: 'all',
  grades: 'all',
})

interface AnalyticsState {
  filters: Omit<AnalyticsFilters, 'region'>
  charts: CustomChart[]
  presets: Preset[]
  setFilters: (f: Omit<AnalyticsFilters, 'region'>) => void
  upsertChart: (c: CustomChart) => void
  removeChart: (id: string) => void
  savePreset: (name: string) => void
  applyPreset: (name: string) => void
  deletePreset: (name: string) => void
}

export const useAnalytics = create<AnalyticsState>()(
  persist(
    (set, get) => ({
      filters: defaultFilters(),
      charts: [],
      presets: [],
      setFilters: (filters) => set({ filters }),
      upsertChart: (c) => set({ charts: get().charts.some((x) => x.id === c.id) ? get().charts.map((x) => (x.id === c.id ? c : x)) : [...get().charts, c] }),
      removeChart: (id) => set({ charts: get().charts.filter((c) => c.id !== id) }),
      savePreset: (name) => set({ presets: [...get().presets.filter((p) => p.name !== name), { name, filters: get().filters, charts: get().charts }] }),
      applyPreset: (name) => {
        const p = get().presets.find((x) => x.name === name)
        if (p) set({ filters: p.filters, charts: p.charts })
      },
      deletePreset: (name) => set({ presets: get().presets.filter((p) => p.name !== name) }),
    }),
    {
      name: 'gv-analytics',
      partialize: (s) => ({ charts: s.charts, presets: s.presets }),
      // v1: metrics were renamed when brewers was dropped and chalkiness added — discard saved charts using unknown metrics.
      version: 1,
      migrate: (persisted) => {
        const p = (persisted ?? {}) as { charts?: CustomChart[]; presets?: Preset[] }
        const valid = (c: CustomChart) => c.primary in METRICS && (c.secondary == null || c.secondary in METRICS)
        return { charts: (p.charts ?? []).filter(valid), presets: (p.presets ?? []).map((x) => ({ ...x, charts: x.charts.filter(valid) })) } as AnalyticsState
      },
    },
  ),
)
