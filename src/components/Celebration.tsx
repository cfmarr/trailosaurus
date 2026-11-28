import { useMemo } from 'react'

const COLORS = ['#FB7423', '#0B9089', '#7AEDEA', '#B56042', '#573324']

export function Confetti({ pieces = 36 }: { pieces?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: `${(i * 97) % 100}%`,
        delay: `${(i % 9) * 70}ms`,
        color: COLORS[i % COLORS.length],
      })),
    [pieces],
  )
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className="confetti"
          style={{ left: b.left, background: b.color, animationDelay: b.delay }}
        />
      ))}
    </div>
  )
}
