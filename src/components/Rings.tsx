import { useEffect, useState, type ReactNode } from 'react'

export interface RingSpec {
  progress: number
  color: string
}

interface RingsProps {
  rings: RingSpec[]
  size?: number
  thickness?: number
  gap?: number
  children?: ReactNode
}

/** Concentric activity-style rings; the first ring is the outermost. */
export function Rings({ rings, size = 140, thickness = 14, gap = 4, children }: RingsProps) {
  // Start empty and fill on mount so rings visibly close.
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const center = size / 2
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-hidden>
        {rings.map((ring, i) => {
          const r = center - thickness / 2 - i * (thickness + gap)
          if (r <= thickness / 2) return null
          const circumference = 2 * Math.PI * r
          const progress = mounted ? Math.min(1, Math.max(0, ring.progress)) : 0
          return (
            <g key={i} transform={`rotate(-90 ${center} ${center})`}>
              <circle
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke={ring.color}
                strokeOpacity={0.18}
                strokeWidth={thickness}
              />
              <circle
                className="ring-arc"
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke={ring.color}
                strokeWidth={thickness}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progress)}
                opacity={progress === 0 ? 0 : 1}
              />
            </g>
          )
        })}
      </svg>
      {children && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}

export const RING_COLORS = {
  project: '#f3692d',
  trail: '#2e9e6b',
  club: '#2f80c9',
} as const
