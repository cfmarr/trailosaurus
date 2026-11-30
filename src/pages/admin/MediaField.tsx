import { ActionIcon, Button, FileButton, Group, Paper, SegmentedControl, Stack, Text, TextInput } from '@mantine/core'
import { IconArrowDown, IconArrowUp, IconPhotoPlus, IconTrash, IconVideoPlus } from '@tabler/icons-react'
import { useState, type Dispatch, type SetStateAction } from 'react'
import { MediaThumb } from '../../components/ProjectMedia'
import { uploadPhoto } from '../../lib/data'
import { MAX_MEDIA, parseVideoUrl } from '../../lib/media'
import type { MediaStage, ProjectMedia } from '../../lib/types'

export function MediaField({
  clubId,
  value,
  onChange,
  defaultStage,
}: {
  clubId: string
  value: ProjectMedia[]
  onChange: Dispatch<SetStateAction<ProjectMedia[]>>
  defaultStage: MediaStage
}) {
  const [uploading, setUploading] = useState(false)
  const [videoUrl, setVideoUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const full = value.length >= MAX_MEDIA

  const patch = (i: number, p: Partial<ProjectMedia>) => onChange(value.map((m, j) => (j === i ? { ...m, ...p } : m)))
  const move = (i: number, d: number) => {
    const next = [...value]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }

  async function upload(files: File[]) {
    if (!files.length) return
    setUploading(true)
    setError(null)
    try {
      const room = files.slice(0, MAX_MEDIA - value.length)
      const results = await Promise.allSettled(room.map((f) => uploadPhoto(clubId, f)))
      const urls = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      const failed = results.length - urls.length
      if (failed) setError(`${failed} photo${failed > 1 ? 's' : ''} failed to upload.`)
      // Edits made while uploading must survive, so append to the latest list.
      onChange((prev) =>
        [...prev, ...urls.map((url) => ({ kind: 'photo' as const, url, stage: defaultStage, caption: '' }))].slice(
          0,
          MAX_MEDIA,
        ),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  function addVideo() {
    const url = videoUrl.trim()
    if (!parseVideoUrl(url)) {
      setError('Paste a YouTube or Vimeo link.')
      return
    }
    setError(null)
    onChange([...value, { kind: 'video', url, stage: defaultStage, caption: '' }])
    setVideoUrl('')
  }

  return (
    <Stack gap="xs">
      <div>
        <Text size="sm" fw={500}>
          Photos & videos
        </Text>
        <Text size="xs" c="dimmed">
          Show the plan before it&apos;s built and the finished work after. The first one is the cover.
        </Text>
      </div>
      {value.map((m, i) => (
        <Paper key={`${m.url}-${i}`} withBorder radius="md" p="xs">
          <Group wrap="nowrap" gap="sm" align="flex-start">
            <MediaThumb item={m} size={64} />
            <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
              <Group gap={4} wrap="nowrap" justify="space-between">
                <SegmentedControl
                  size="xs"
                  value={m.stage}
                  onChange={(v) => patch(i, { stage: v as MediaStage })}
                  data={[
                    { value: 'plan', label: 'Plan' },
                    { value: 'done', label: 'Done' },
                  ]}
                />
                <Group gap={2} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label="Move up"
                  >
                    <IconArrowUp size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    disabled={i === value.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label="Move down"
                  >
                    <IconArrowDown size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => onChange(value.filter((_, j) => j !== i))}
                    aria-label="Remove"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
              <TextInput
                size="xs"
                placeholder="Caption (optional)"
                value={m.caption}
                onChange={(e) => patch(i, { caption: e.currentTarget.value })}
              />
            </Stack>
          </Group>
        </Paper>
      ))}
      <FileButton onChange={upload} accept="image/*" multiple disabled={full}>
        {(props) => (
          <Button
            {...props}
            variant="default"
            size="xs"
            loading={uploading}
            leftSection={<IconPhotoPlus size={14} />}
            w="fit-content"
          >
            Add photos
          </Button>
        )}
      </FileButton>
      <Group gap="xs" wrap="nowrap">
        <TextInput
          size="xs"
          style={{ flex: 1 }}
          placeholder="Paste a YouTube or Vimeo link"
          value={videoUrl}
          disabled={full}
          onChange={(e) => setVideoUrl(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addVideo()
            }
          }}
        />
        <Button
          size="xs"
          variant="default"
          leftSection={<IconVideoPlus size={14} />}
          onClick={addVideo}
          disabled={full || !videoUrl.trim()}
        >
          Add video
        </Button>
      </Group>
      {full && (
        <Text size="xs" c="dimmed">
          {MAX_MEDIA} is the limit per project.
        </Text>
      )}
      {error && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}
    </Stack>
  )
}
