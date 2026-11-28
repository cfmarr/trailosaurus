import { Alert, Button, Group, Modal, NumberInput, Select, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useState } from 'react'
import { CATEGORIES } from '../../components/categories'
import { TrailMap } from '../../components/TrailMap'
import { useClubData } from '../../lib/ClubDataContext'
import { deleteProject, saveProject } from '../../lib/data'
import { formatCents } from '../../lib/money'
import type { LngLat, Project, ProjectCategory, ProjectMedia, ProjectStatus } from '../../lib/types'
import { MediaField } from './MediaField'

export function ProjectFormModal({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { club, clubId, trails, projects } = useClubData()
  const isMobile = useMediaQuery('(max-width: 48em)')
  const [title, setTitle] = useState(project?.title ?? '')
  const [summary, setSummary] = useState(project?.summary ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [category, setCategory] = useState<ProjectCategory>(project?.category ?? 'maintenance')
  const [trailId, setTrailId] = useState<string | null>(project?.trailId ?? null)
  const [costDollars, setCostDollars] = useState<number | string>(project ? project.costCents / 100 : '')
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'funding')
  const [location, setLocation] = useState<LngLat | null>(project?.location ?? null)
  const [media, setMedia] = useState<ProjectMedia[]>(project?.media ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cost = typeof costDollars === 'number' ? Math.round(costDollars * 100) : 0
  const valid = title.trim() && cost > 0 && location

  async function save() {
    if (!valid) return
    setSaving(true)
    setError(null)
    // Gifts can land while the form is open, so derive status from the live project unless the manager changed it.
    const live = projects.find((p) => p.id === project?.id) ?? project
    let nextStatus = live && status === project?.status ? live.status : status
    if (live && nextStatus === 'funding' && cost <= live.raisedCents) nextStatus = 'funded'
    else if (live && nextStatus === 'funded' && status === project?.status && cost > live.costCents && cost > live.raisedCents)
      nextStatus = 'funding'
    try {
      await saveProject(clubId, project?.id ?? null, {
        title: title.trim(),
        summary: summary.trim(),
        description: description.trim(),
        category,
        trailId,
        costCents: cost,
        ...(!live || nextStatus !== live.status ? { status: nextStatus } : {}),
        location,
        media,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setSaving(false)
    }
  }

  async function remove() {
    if (!project || !window.confirm(`Delete "${project.title}"?`)) return
    await deleteProject(clubId, project.id)
    onClose()
  }

  if (!club) return null
  return (
    <Modal opened onClose={onClose} title={project ? 'Edit project' : 'New project'} size="lg" fullScreen={isMobile}>
      <Stack>
        <TextInput label="Title" placeholder="Replace the creek bridge" value={title} onChange={(e) => setTitle(e.currentTarget.value)} required />
        <TextInput label="One-line pitch" placeholder="Why it matters, in a sentence" value={summary} onChange={(e) => setSummary(e.currentTarget.value)} />
        <Group grow>
          <Select
            label="Type"
            data={Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: c.label }))}
            value={category}
            onChange={(v) => v && setCategory(v as ProjectCategory)}
            allowDeselect={false}
          />
          <Select
            label="Trail"
            placeholder="None"
            data={trails.map((t) => ({ value: t.id, label: t.name }))}
            value={trailId}
            onChange={setTrailId}
            clearable
          />
        </Group>
        <Group grow align="flex-start">
          <NumberInput label="Cost" prefix="$" thousandSeparator="," min={1} value={costDollars} onChange={setCostDollars} required />
          <Select
            label="Status"
            data={[
              { value: 'funding', label: 'Raising money' },
              { value: 'funded', label: 'Funded' },
              { value: 'complete', label: 'Complete' },
            ]}
            value={status}
            onChange={(v) => v && setStatus(v as ProjectStatus)}
            allowDeselect={false}
          />
        </Group>
        {project && (
          <Text size="xs" c="dimmed">
            Raised so far: {formatCents(project.raisedCents)} from {project.donorCount} gifts
          </Text>
        )}
        <Textarea label="Details" autosize minRows={3} value={description} onChange={(e) => setDescription(e.currentTarget.value)} />
        <div>
          <Text size="sm" fw={500}>
            Location <span style={{ color: 'var(--mantine-color-red-6)' }}>*</span>
          </Text>
          <Text size="xs" c="dimmed" mb={4}>
            Tap the map to drop the pin.
          </Text>
          <TrailMap
            center={location ?? club.center}
            zoom={location ? 15 : club.zoom}
            trails={trails}
            pickedLocation={location}
            onMapClick={setLocation}
            style={{ height: 260, borderRadius: 8, overflow: 'hidden' }}
          />
        </div>
        <MediaField clubId={clubId} value={media} onChange={setMedia} defaultStage={status === 'complete' ? 'done' : 'plan'} />
        {error && <Alert color="red">{error}</Alert>}
        <Group justify="space-between">
          {project && project.raisedCents === 0 ? (
            <Button variant="subtle" color="red" onClick={remove}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={save} loading={saving} disabled={!valid}>
            Save project
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
