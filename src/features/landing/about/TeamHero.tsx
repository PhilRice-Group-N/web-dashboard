import { useState } from 'react'
import { cn } from '@/lib/utils'
import { DuotonePhoto } from './DuotonePhoto'
import { TEAM } from './team'

/**
 * Group photo of the team. Drop it in public/about/ and set the path here
 * (landscape 16:10, ~1600×1000 JPG). Until then a collage of the individual photos is shown.
 */
const TEAM_PHOTO: string | null = null

export function TeamHero() {
  const [hover, setHover] = useState<string | null>(null)

  if (TEAM_PHOTO) {
    return (
      <div className="overflow-hidden rounded-2xl shadow-[0_24px_50px_-20px_rgba(20,35,26,0.45)]">
        <img src={TEAM_PHOTO} alt="The GrainVision team" className="aspect-[16/10] w-full object-cover" />
      </div>
    )
  }

  // Collage: first member large on the left, the other four in a 2×2 grid.
  return (
    <div className="grid aspect-[16/10] grid-cols-3 grid-rows-2 gap-2 overflow-hidden rounded-2xl shadow-[0_24px_50px_-20px_rgba(20,35,26,0.45)]" aria-label="The GrainVision team">
      {TEAM.map((m, i) => (
        <figure
          key={m.name}
          className={cn('group relative overflow-hidden', i === 0 && 'row-span-2')}
          onPointerEnter={() => setHover(m.name)}
          onPointerLeave={() => setHover(null)}
        >
          {m.photo && <DuotonePhoto src={m.photo} alt={m.name} focus={m.focus} color={hover === m.name} className="h-full w-full" />}
          <figcaption className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">{m.name}</figcaption>
        </figure>
      ))}
    </div>
  )
}
