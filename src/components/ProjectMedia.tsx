import { AspectRatio, Badge, Group, SegmentedControl, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconPlayerPlayFilled } from '@tabler/icons-react'
import { useState } from 'react'
import { mediaThumb, parseVideoUrl, STAGE_LABELS } from '../lib/media'
import type { MediaStage, ProjectMedia } from '../lib/types'

export function MediaThumb({ item, size }: { item: ProjectMedia; size: number }) {
  const src = mediaThumb(item)
  return (
    <span className="media-thumb" style={{ width: size, height: size }}>
      {src && <img src={src} alt="" loading="lazy" decoding="async" />}
      {item.kind === 'video' && (
        <span className="media-play">
          <IconPlayerPlayFilled size={Math.round(size * 0.34)} />
        </span>
      )}
    </span>
  )
}

/** Videos stay a static thumbnail until tapped, so no player loads unless someone wants it. */
function MediaViewer({ item }: { item: ProjectMedia }) {
  const [playing, setPlaying] = useState(false)
  const video = item.kind === 'video' ? parseVideoUrl(item.url) : null
  return (
    <AspectRatio ratio={16 / 9} className="media-frame">
      {item.kind === 'photo' ? (
        <img src={item.url} alt={item.caption} loading="lazy" decoding="async" />
      ) : video && playing ? (
        <iframe
          src={video.embedUrl}
          title={item.caption || 'Project video'}
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
        />
      ) : video ? (
        <button type="button" className="video-facade" onClick={() => setPlaying(true)} aria-label="Play video">
          {video.thumbUrl && <img src={video.thumbUrl} alt="" loading="lazy" decoding="async" />}
          <span className="media-play">
            <IconPlayerPlayFilled size={44} />
          </span>
        </button>
      ) : (
        <Text size="sm" c="dimmed">
          Video unavailable
        </Text>
      )}
    </AspectRatio>
  )
}

export function MediaGallery({ media, initialStage }: { media: ProjectMedia[]; initialStage: MediaStage }) {
  const stages = (['plan', 'done'] as const).filter((s) => media.some((m) => m.stage === s))
  const [stage, setStage] = useState<MediaStage>(stages.includes(initialStage) ? initialStage : stages[0])
  const [index, setIndex] = useState(0)
  const shown = media.filter((m) => m.stage === stage)
  const current = shown[Math.min(index, shown.length - 1)]
  if (!current) return null

  return (
    <Stack gap={8}>
      {stages.length > 1 && (
        <SegmentedControl
          size="xs"
          fullWidth
          value={stage}
          onChange={(v) => {
            setStage(v as MediaStage)
            setIndex(0)
          }}
          data={stages.map((s) => ({
            value: s,
            label: `${STAGE_LABELS[s]} (${media.filter((m) => m.stage === s).length})`,
          }))}
        />
      )}
      <MediaViewer key={current.url} item={current} />
      <Group gap={8} wrap="nowrap" align="flex-start">
        <Badge size="sm" variant="light" color={current.stage === 'done' ? 'forest' : 'blaze'} style={{ flex: 'none' }}>
          {STAGE_LABELS[current.stage]}
        </Badge>
        {current.caption && (
          <Text size="xs" c="dimmed">
            {current.caption}
          </Text>
        )}
      </Group>
      {shown.length > 1 && (
        <div className="media-strip">
          {shown.map((m, i) => (
            <UnstyledButton
              key={m.url}
              onClick={() => setIndex(i)}
              aria-label={`Show ${m.kind} ${i + 1}`}
              aria-pressed={m === current}
              className="media-strip-item"
              data-active={m === current || undefined}
            >
              <MediaThumb item={m} size={52} />
            </UnstyledButton>
          ))}
        </div>
      )}
    </Stack>
  )
}
