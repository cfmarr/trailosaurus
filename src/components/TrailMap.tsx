import maplibregl, { type GeoJSONSource, type PaddingOptions } from 'maplibre-gl'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { pathBounds } from '../lib/geo'
import type { LngLat, Project, Trail } from '../lib/types'
import { ProjectPin } from './ProjectPin'

export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

interface TrailMapProps {
  center: LngLat
  zoom: number
  trails: Trail[]
  projects?: Project[]
  selectedTrailId?: string | null
  selectedProjectId?: string | null
  onSelectTrail?: (id: string) => void
  onSelectProject?: (id: string) => void
  onBackgroundClick?: () => void
  /** When set, map clicks are captured (drawing or placing a pin) instead of selecting trails. */
  onMapClick?: (lngLat: LngLat) => void
  draft?: LngLat[][]
  draftColor?: string
  pickedLocation?: LngLat | null
  padding?: PaddingOptions
  /** Fit the initial view to these bounds instead of center/zoom. */
  initialBounds?: [LngLat, LngLat] | null
  className?: string
  style?: CSSProperties
}

interface PinEntry {
  marker: maplibregl.Marker
  root: Root
}

const NO_PADDING: PaddingOptions = { top: 0, bottom: 0, left: 0, right: 0 }

function trailsGeoJSON(trails: Trail[], selectedTrailId: string | null | undefined) {
  return {
    type: 'FeatureCollection' as const,
    features: trails
      .filter((t) => t.path.length > 0)
      .map((t) => ({
        type: 'Feature' as const,
        properties: {
          id: t.id,
          name: t.name,
          status: t.status,
          color: t.color,
          selected: t.id === selectedTrailId,
        },
        geometry: { type: 'MultiLineString' as const, coordinates: t.path },
      })),
  }
}

function draftGeoJSON(draft: LngLat[][]) {
  return {
    type: 'FeatureCollection' as const,
    features: [
      ...draft
        .filter((line) => line.length > 1)
        .map((line) => ({
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'LineString' as const, coordinates: line },
        })),
      ...draft.flat().map((point) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Point' as const, coordinates: point },
      })),
    ],
  }
}

export function TrailMap({
  center,
  zoom,
  trails,
  projects = [],
  selectedTrailId,
  selectedProjectId,
  onSelectTrail,
  onSelectProject,
  onBackgroundClick,
  onMapClick,
  draft,
  draftColor = '#573324',
  pickedLocation,
  padding = NO_PADDING,
  initialBounds,
  className,
  style,
}: TrailMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const pinsRef = useRef(new Map<string, PinEntry>())
  const pickedMarkerRef = useRef<maplibregl.Marker | null>(null)
  const [ready, setReady] = useState(false)

  // Keep the latest callbacks reachable from map event handlers registered once.
  const handlers = useRef({ onSelectTrail, onSelectProject, onBackgroundClick, onMapClick })
  useEffect(() => {
    handlers.current = { onSelectTrail, onSelectProject, onBackgroundClick, onMapClick }
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const map = new maplibregl.Map({
      container,
      style: MAP_STYLE,
      center,
      zoom,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(
      new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }),
      'top-right',
    )

    map.on('load', () => {
      muteBasemap(map)
      map.addSource('trails', { type: 'geojson', data: trailsGeoJSON([], null) })
      map.addSource('draft', { type: 'geojson', data: draftGeoJSON([]) })
      map.addLayer({
        id: 'trail-casing',
        type: 'line',
        source: 'trails',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': ['case', ['get', 'selected'], 11, 7],
          'line-opacity': 0.9,
        },
      })
      map.addLayer({
        id: 'trail-open',
        type: 'line',
        source: 'trails',
        filter: ['==', ['get', 'status'], 'open'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['get', 'selected'], 6, 3.5] },
      })
      map.addLayer({
        id: 'trail-planned',
        type: 'line',
        source: 'trails',
        filter: ['==', ['get', 'status'], 'planned'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['get', 'selected'], 6, 4],
          'line-dasharray': [1.4, 1.1],
        },
      })
      map.addLayer({
        id: 'trail-hit',
        type: 'line',
        source: 'trails',
        paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 22 },
      })
      map.addLayer({
        id: 'trail-label',
        type: 'symbol',
        source: 'trails',
        minzoom: 12.5,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'symbol-spacing': 400,
        },
        paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#EFE5DB', 'text-halo-width': 2 },
      })
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': draftColor, 'line-width': 4 },
      })
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 4,
          'circle-color': '#fff',
          'circle-stroke-color': draftColor,
          'circle-stroke-width': 2,
        },
      })
      map.resize()
      if (initialBounds) map.fitBounds(initialBounds, { padding: addPadding(padding, 24), duration: 0 })
      setReady(true)
    })

    map.on('click', (e) => {
      const { onMapClick: capture, onSelectTrail: selectTrail, onBackgroundClick: background } =
        handlers.current
      if (capture) {
        capture([e.lngLat.lng, e.lngLat.lat])
        return
      }
      const hit = map.queryRenderedFeatures(e.point, { layers: ['trail-hit'] })[0]
      if (hit && selectTrail) selectTrail(String(hit.properties.id))
      else background?.()
    })
    map.on('mousemove', 'trail-hit', () => {
      if (!handlers.current.onMapClick) map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'trail-hit', () => {
      map.getCanvas().style.cursor = handlers.current.onMapClick ? 'crosshair' : ''
    })

    const resize = new ResizeObserver(() => map.resize())
    resize.observe(container)
    const pins = pinsRef.current
    return () => {
      resize.disconnect()
      const roots = [...pins.values()].map((p) => p.root)
      pins.clear()
      map.remove()
      mapRef.current = null
      // Defer unmounting pin roots; React warns when unmounting during a render cleanup.
      setTimeout(() => roots.forEach((r) => r.unmount()))
    }
    // The map is created once; later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (map) map.getCanvas().style.cursor = onMapClick ? 'crosshair' : ''
  }, [onMapClick, ready])

  useEffect(() => {
    if (!ready) return
    const source = mapRef.current?.getSource<GeoJSONSource>('trails')
    source?.setData(trailsGeoJSON(trails, selectedTrailId))
  }, [ready, trails, selectedTrailId])

  useEffect(() => {
    if (!ready) return
    mapRef.current?.getSource<GeoJSONSource>('draft')?.setData(draftGeoJSON(draft ?? []))
  }, [ready, draft])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const pins = pinsRef.current
    const seen = new Set<string>()
    for (const project of projects) {
      seen.add(project.id)
      let entry = pins.get(project.id)
      if (!entry) {
        const el = document.createElement('div')
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          handlers.current.onSelectProject?.(project.id)
        })
        entry = { marker: new maplibregl.Marker({ element: el }).setLngLat(project.location).addTo(map), root: createRoot(el) }
        pins.set(project.id, entry)
      }
      entry.marker.setLngLat(project.location)
      entry.root.render(<ProjectPin project={project} selected={project.id === selectedProjectId} />)
      entry.marker.getElement().style.zIndex = project.id === selectedProjectId ? '2' : '1'
    }
    for (const [id, entry] of pins) {
      if (seen.has(id)) continue
      entry.marker.remove()
      setTimeout(() => entry.root.unmount())
      pins.delete(id)
    }
  }, [projects, selectedProjectId])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!pickedLocation) {
      pickedMarkerRef.current?.remove()
      pickedMarkerRef.current = null
      return
    }
    if (!pickedMarkerRef.current) {
      pickedMarkerRef.current = new maplibregl.Marker({ color: '#FB7423' }).setLngLat(pickedLocation).addTo(map)
    } else {
      pickedMarkerRef.current.setLngLat(pickedLocation)
    }
  }, [pickedLocation])

  // Move the camera only when the selection changes, not on every data update.
  const focusedRef = useRef<string | null>(null)
  const project = projects.find((p) => p.id === selectedProjectId)
  const trail = trails.find((t) => t.id === selectedTrailId)
  const focusKey = project ? `p:${project.id}` : trail ? `t:${trail.id}` : null
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || focusKey === focusedRef.current) return
    focusedRef.current = focusKey
    if (project) {
      map.easeTo({ center: project.location, zoom: Math.max(map.getZoom(), 14.5), padding, duration: 700 })
    } else if (trail) {
      const bounds = pathBounds(trail.path)
      if (bounds) map.fitBounds(bounds, { padding: addPadding(padding, 40), duration: 700, maxZoom: 15 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, ready])

  return <div ref={containerRef} className={className} style={style} />
}

function addPadding(p: PaddingOptions, extra: number): PaddingOptions {
  return {
    top: (p.top ?? 0) + extra,
    bottom: (p.bottom ?? 0) + extra,
    left: (p.left ?? 0) + extra,
    right: (p.right ?? 0) + extra,
  }
}

/** Tones the basemap down to warm clay so trails, pins and rings carry the color. */
function muteBasemap(map: maplibregl.Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', '#EFE5DB')
    else if (layer.type === 'fill') map.setPaintProperty(layer.id, 'fill-opacity', 0.45)
    else if (layer.type === 'fill-extrusion') map.setLayoutProperty(layer.id, 'visibility', 'none')
  }
}
