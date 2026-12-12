/** Group photo of the team (original kept in screenshots/Team/whole_team.png). */
const TEAM_PHOTO = '/team/whole_team.webp'

export function TeamHero() {
  return (
    <div className="overflow-hidden rounded-2xl shadow-[0_24px_50px_-20px_rgba(20,35,26,0.45)]">
      <img src={TEAM_PHOTO} alt="The GrainVision team" width={1014} height={978} className="aspect-[5/4] w-full object-cover" style={{ objectPosition: '50% 55%' }} />
    </div>
  )
}
