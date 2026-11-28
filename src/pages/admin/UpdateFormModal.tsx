import { Alert, Button, Group, Modal, Select, Stack, TextInput, Textarea } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useState } from 'react'
import { useClubData } from '../../lib/ClubDataContext'
import { deleteUpdate, saveUpdate } from '../../lib/data'
import type { TrailUpdate } from '../../lib/types'
import { PhotoField } from './PhotoField'

export function UpdateFormModal({ update, onClose }: { update: TrailUpdate | null; onClose: () => void }) {
  const { clubId, projects } = useClubData()
  const isMobile = useMediaQuery('(max-width: 48em)')
  const [title, setTitle] = useState(update?.title ?? '')
  const [body, setBody] = useState(update?.body ?? '')
  const [projectId, setProjectId] = useState<string | null>(update?.projectId ?? null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(update?.photoUrl ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await saveUpdate(clubId, update?.id ?? null, { title: title.trim(), body: body.trim(), projectId, photoUrl })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setSaving(false)
    }
  }

  async function remove() {
    if (!update || !window.confirm('Delete this post?')) return
    await deleteUpdate(clubId, update.id)
    onClose()
  }

  return (
    <Modal opened onClose={onClose} title={update ? 'Edit post' : 'New post'} fullScreen={isMobile}>
      <Stack>
        <TextInput label="Headline" value={title} onChange={(e) => setTitle(e.currentTarget.value)} required />
        <Textarea label="Post" autosize minRows={4} value={body} onChange={(e) => setBody(e.currentTarget.value)} />
        <Select
          label="About project"
          placeholder="Whole club"
          data={projects.map((p) => ({ value: p.id, label: p.title }))}
          value={projectId}
          onChange={setProjectId}
          clearable
        />
        <PhotoField clubId={clubId} value={photoUrl} onChange={setPhotoUrl} />
        {error && <Alert color="red">{error}</Alert>}
        <Group justify="space-between">
          {update ? (
            <Button variant="subtle" color="red" onClick={remove}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={save} loading={saving} disabled={!title.trim()}>
            Post
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
