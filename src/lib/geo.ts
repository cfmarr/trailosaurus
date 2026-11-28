import type { LngLat } from './types'

const EARTH_RADIUS_MILES = 3958.8

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function distanceMiles([lng1, lat1]: LngLat, [lng2, lat2]: LngLat): number {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a))
}

export function pathLengthMiles(path: LngLat[][]): number {
  return path.reduce(
    (total, line) =>
      total + line.slice(1).reduce((sum, point, i) => sum + distanceMiles(line[i], point), 0),
    0,
  )
}

export function pathBounds(path: LngLat[][]): [LngLat, LngLat] | null {
  const points = path.flat()
  if (points.length === 0) return null
  const lngs = points.map((p) => p[0])
  const lats = points.map((p) => p[1])
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ]
}

/** Firestore cannot store nested arrays, so trail paths are stored as JSON text. */
export function encodePath(path: LngLat[][]): string {
  return JSON.stringify(path.map((line) => line.map(([lng, lat]) => [round5(lng), round5(lat)])))
}

export function decodePath(raw: unknown): LngLat[][] {
  if (typeof raw !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(Array.isArray).map((line: unknown[]) =>
      line.filter(
        (p): p is LngLat =>
          Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number'),
      ),
    )
  } catch {
    return []
  }
}

function round5(n: number): number {
  return Math.round(n * 1e5) / 1e5
}
