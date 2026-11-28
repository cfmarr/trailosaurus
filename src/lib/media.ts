import type { MediaStage, Project, ProjectMedia } from './types'

export const MAX_MEDIA = 20

export const STAGE_LABELS: Record<MediaStage, string> = {
  plan: 'The plan',
  done: 'Done',
}

export interface VideoEmbed {
  provider: 'youtube' | 'vimeo'
  id: string
  embedUrl: string
  thumbUrl: string | null
}

/** Accepts the usual YouTube and Vimeo share/watch/embed links. */
export function parseVideoUrl(raw: string): VideoEmbed | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.replace(/^(www\.|m\.)/, '')

  let yt: string | null | undefined = null
  if (host === 'youtu.be') yt = url.pathname.split('/')[1]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com')
    yt = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
  if (yt && /^[\w-]{11}$/.test(yt))
    return {
      provider: 'youtube',
      id: yt,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`,
      thumbUrl: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`,
    }

  let vimeoId: string | undefined
  let hash = url.searchParams.get('h')
  if (host === 'vimeo.com') {
    // vimeo.com/<id>, vimeo.com/<id>/<unlisted hash>, vimeo.com/channels/<name>/<id>,
    // vimeo.com/showcase/<showcase id>/video/<id>
    const segs = url.pathname.split('/').filter(Boolean)
    const after = segs.lastIndexOf('video') + 1
    const i = segs.findIndex((seg, k) => k >= after && /^\d{5,12}$/.test(seg))
    if (i >= 0 && i === segs.length - 1) vimeoId = segs[i]
    else if (i >= 0 && i === segs.length - 2 && /^[\da-f]{6,}$/.test(segs[i + 1])) {
      vimeoId = segs[i]
      hash = segs[i + 1]
    }
  } else if (host === 'player.vimeo.com') vimeoId = url.pathname.match(/^\/video\/(\d{5,12})\/?$/)?.[1]
  if (vimeoId) {
    const params = new URLSearchParams({ autoplay: '1', dnt: '1', ...(hash ? { h: hash } : {}) })
    return {
      provider: 'vimeo',
      id: vimeoId,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}?${params}`,
      thumbUrl: null,
    }
  }
  return null
}

export function mediaThumb(item: ProjectMedia): string | null {
  return item.kind === 'photo' ? item.url : (parseVideoUrl(item.url)?.thumbUrl ?? null)
}

/** Finished work leads once a project is complete; otherwise the plan does. */
export function coverMedia(project: Pick<Project, 'media' | 'status'>): ProjectMedia | null {
  const lead: MediaStage = project.status === 'complete' ? 'done' : 'plan'
  return project.media.find((m) => m.stage === lead) ?? project.media[0] ?? null
}
