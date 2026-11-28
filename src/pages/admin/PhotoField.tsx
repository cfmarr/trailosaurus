import { Button, FileButton, Group, Image, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import { uploadPhoto } from '../../lib/data'

export function PhotoField({
  clubId,
  value,
  onChange,
}: {
  clubId: string
  value: string | null
  onChange: (url: string | null) => void
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(file: File | null) {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      onChange(await uploadPhoto(clubId, file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Stack gap={4}>
      <Text size="sm" fw={500}>
        Photo
      </Text>
      {value && <Image src={value} h={140} radius="sm" alt="" />}
      <Group gap="xs">
        <FileButton onChange={upload} accept="image/*">
          {(props) => (
            <Button {...props} variant="default" size="xs" loading={uploading}>
              {value ? 'Replace photo' : 'Upload photo'}
            </Button>
          )}
        </FileButton>
        {value && (
          <Button variant="subtle" color="red" size="xs" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </Group>
      {error && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}
    </Stack>
  )
}
