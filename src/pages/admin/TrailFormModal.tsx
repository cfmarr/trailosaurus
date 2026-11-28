import { Alert, Button, Checkbox, ColorInput, Group, Modal, SegmentedControl, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useState } from 'react'
import { TrailMap } from '../../components/TrailMap'
import { useClubData } from '../../lib/ClubDataContext'
import { deleteTrail, saveTrail } from '../../lib/data'
import { pathBounds, pathLengthMiles } from '../../lib/geo'
import type { Activity, LngLat, Trail, TrailStatus } from '../../lib/types'

const SWATCHES = ['#B56042', '#0B9089', '#384041', '#573324', '#FB7423', '#087570']

export function TrailFormModal({ trail, onClose }: { trail: Trail | null; onClose: () => void }) {
  const { club, clubId, trails, projects } = useClubData()
  const isMobile = useMediaQuery('(max-width: 48em)')
  const [name, setName] = useState(trail?.name ?? '')
  const [status, setStatus] = useState<TrailStatus>(trail?.status ?? 'planned')
  const [activities, setActivities] = useState<Activity[]>(trail?.activities ?? ['bike', 'run', 'hike'])
  const [description, setDescription] = useState(trail?.description ?? '')
  const [color, setColor] = useState(trail?.color ?? SWATCHES[3])
  const [path, setPath] = useState<LngLat[][]>(trail?.path ?? [[]])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const lines = path.filter((l) => l.length > 1)
  const valid = name.trim() && lines.length > 0
  const otherTrails = trails.filter((t) => t.id !== trail?.id)

  const addPoint = (point: LngLat) => setPath((p) => [...p.slice(0, -1), [...(p.at(-1) ?? []), point]])
  const undo = () =>
    setPath((p) => {
      const last = p.at(-1) ?? []
      if (last.length > 0) return [...p.slice(0, -1), last.slice(0, -1)]
      return p.length > 1 ? p.slice(0, -1) : p
    })

  async function save() {
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      await saveTrail(clubId, trail?.id ?? null, {
        name: name.trim(),
        status,
        activities,
        description: description.trim(),
        color,
        path: lines,
        sortOrder: trail?.sortOrder ?? trails.length + 1,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setSaving(false)
    }
  }

  async function remove() {
    if (!trail) return
    if (projects.some((p) => p.trailId === trail.id)) {
      setError('Move or delete this trail’s projects first.')
      return
    }
    if (!window.confirm(`Delete "${trail.name}"?`)) return
    await deleteTrail(clubId, trail.id)
    onClose()
  }

  if (!club) return null
  return (
    <Modal opened onClose={onClose} title={trail ? 'Edit trail' : 'New trail'} size="xl" fullScreen={isMobile}>
      <Stack>
        <TextInput label="Name" value={name} onChange={(e) => setName(e.currentTarget.value)} required />
        <SegmentedControl
          value={status}
          onChange={(v) => setStatus(v as TrailStatus)}
          data={[
            { value: 'open', label: 'Open trail' },
            { value: 'planned', label: 'Planned trail' },
          ]}
        />
        <Checkbox.Group label="Used for" value={activities} onChange={(v) => setActivities(v as Activity[])}>
          <Group mt={4}>
            <Checkbox value="bike" label="Biking" />
            <Checkbox value="run" label="Running" />
            <Checkbox value="hike" label="Hiking" />
          </Group>
        </Checkbox.Group>
        <Textarea label="Description" autosize minRows={2} value={description} onChange={(e) => setDescription(e.currentTarget.value)} />
        <ColorInput label="Line color" value={color} onChange={setColor} swatches={SWATCHES} swatchesPerRow={6} />
        <div>
          <Group justify="space-between" mb={4}>
            <div>
              <Text size="sm" fw={500}>
                Route
              </Text>
              <Text size="xs" c="dimmed">
                Tap the map to add points. {pathLengthMiles(lines).toFixed(2)} mi
              </Text>
            </div>
            <Group gap={4}>
              <Button size="compact-xs" variant="default" onClick={undo}>
                Undo
              </Button>
              <Button size="compact-xs" variant="default" onClick={() => setPath((p) => [...p, []])} disabled={(path.at(-1)?.length ?? 0) < 2}>
                New segment
              </Button>
              <Button size="compact-xs" variant="subtle" color="red" onClick={() => setPath([[]])}>
                Clear
              </Button>
            </Group>
          </Group>
          <TrailMap
            center={club.center}
            zoom={club.zoom}
            initialBounds={pathBounds(trail?.path ?? [])}
            trails={otherTrails}
            draft={path}
            draftColor={color}
            onMapClick={addPoint}
            style={{ height: isMobile ? 360 : 420, borderRadius: 8, overflow: 'hidden' }}
          />
        </div>
        {error && <Alert color="red">{error}</Alert>}
        <Group justify="space-between">
          {trail ? (
            <Button variant="subtle" color="red" onClick={remove}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={save} loading={saving} disabled={!valid}>
            Save trail
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
