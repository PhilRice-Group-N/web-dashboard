/** Lightweight SVG illustrations standing in for the photography in the Figma frames. */

export function RiceTerraces({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Rice terraces at dawn">
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#dfe3d8" />
          <stop offset="1" stopColor="#f2ead6" />
        </linearGradient>
        <linearGradient id="field" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#7fa05a" />
          <stop offset="1" stopColor="#3f6a33" />
        </linearGradient>
      </defs>
      <rect width="600" height="380" fill="url(#sky)" />
      <path d="M0 150 Q 80 90 170 130 T 330 110 T 470 120 T 600 100 V 220 H 0Z" fill="#9aa996" opacity="0.7" />
      <path d="M0 175 Q 120 120 240 160 T 460 150 T 600 150 V 240 H 0Z" fill="#6f8a63" opacity="0.85" />
      <rect y="190" width="600" height="190" fill="url(#field)" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M ${-40 + i * 10} ${200 + i * 15} Q 300 ${185 + i * 16} 640 ${205 + i * 14}`} stroke="#c8d68c" strokeOpacity={0.35} strokeWidth={1.5} fill="none" />
      ))}
      <path d="M290 380 L 330 200 L 345 200 L 330 380 Z" fill="#b9a77a" opacity="0.6" />
      <g fill="#294a26" opacity="0.8">
        <circle cx="470" cy="190" r="16" />
        <circle cx="490" cy="186" r="12" />
        <rect x="477" y="196" width="3" height="16" />
        <circle cx="90" cy="196" r="13" />
        <rect x="88" y="200" width="3" height="14" />
      </g>
    </svg>
  )
}

export function RiceMacro({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Close-up of a rice kernel">
      <defs>
        <radialGradient id="kern" cx="45%" cy="40%" r="65%">
          <stop offset="0" stopColor="#f4efe2" />
          <stop offset="0.7" stopColor="#d6cbb1" />
          <stop offset="1" stopColor="#a99c7f" />
        </radialGradient>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="3" />
          <feColorMatrix values="0 0 0 0 0.4  0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0.25 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <rect width="600" height="260" fill="#6b5f4b" />
      <rect width="600" height="260" fill="#b6a88a" opacity="0.4" />
      <ellipse cx="300" cy="160" rx="260" ry="110" fill="url(#kern)" />
      <ellipse cx="300" cy="160" rx="260" ry="110" fill="#fff" filter="url(#grain)" />
    </svg>
  )
}

export function ForestCanopy({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 340" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Looking up into a forest canopy">
      <rect width="600" height="340" fill="#dfe7e2" />
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2
        return <path key={i} d={`M300 170 L ${300 + Math.cos(a) * 420} ${170 + Math.sin(a) * 420}`} stroke="#4c4234" strokeWidth={6 - (i % 3) * 1.5} />
      })}
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i * 137.5 * Math.PI) / 180
        const d = 80 + ((i * 37) % 260)
        return <circle key={i} cx={300 + Math.cos(a) * d} cy={170 + Math.sin(a) * d * 0.8} r={24 + (i % 5) * 6} fill={i % 3 ? '#4e7a3d' : '#7ea45a'} opacity={0.55} />
      })}
      <circle cx="300" cy="170" r="50" fill="#f3f6ef" opacity="0.6" />
    </svg>
  )
}
