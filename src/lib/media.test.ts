import { describe, expect, it } from 'vitest'
import { coverMedia, parseVideoUrl } from './media'
import type { ProjectMedia } from './types'

describe('parseVideoUrl', () => {
  it.each([
    'https://www.youtube.com/watch?v=3XBwsJytTSI&t=12s',
    'https://youtu.be/3XBwsJytTSI?si=abc',
    'https://m.youtube.com/shorts/3XBwsJytTSI',
    'https://www.youtube.com/embed/3XBwsJytTSI',
  ])('reads YouTube link %s', (link) => {
    expect(parseVideoUrl(link)).toMatchObject({
      provider: 'youtube',
      id: '3XBwsJytTSI',
    })
  })

  it('uses the privacy-enhanced YouTube player', () => {
    expect(parseVideoUrl('https://youtu.be/3XBwsJytTSI')?.embedUrl).toMatch(
      /^https:\/\/www\.youtube-nocookie\.com\/embed\//,
    )
  })

  it('reads Vimeo links, keeping the unlisted hash', () => {
    expect(parseVideoUrl('https://vimeo.com/76979871')).toMatchObject({
      provider: 'vimeo',
      id: '76979871',
    })
    expect(parseVideoUrl('https://vimeo.com/76979871/8272103f6e')?.embedUrl).toContain('h=8272103f6e')
    expect(parseVideoUrl('https://vimeo.com/76979871/123456')).toMatchObject({ id: '76979871' })
    expect(parseVideoUrl('https://vimeo.com/76979871/123456')?.embedUrl).toContain('h=123456')
    expect(parseVideoUrl('https://vimeo.com/channels/staffpicks/76979871')).toMatchObject({ id: '76979871' })
    expect(parseVideoUrl('https://vimeo.com/showcase/1234567/video/76979871')).toMatchObject({ id: '76979871' })
    expect(parseVideoUrl('https://player.vimeo.com/video/76979871?h=abc123')?.embedUrl).toContain('h=abc123')
  })

  it.each([
    '',
    'not a url',
    'https://example.com/watch?v=3XBwsJytTSI',
    'javascript:alert(1)',
    'https://youtube.com/watch?v=short',
  ])('rejects %s', (link) => expect(parseVideoUrl(link)).toBeNull())
})

describe('coverMedia', () => {
  const plan: ProjectMedia = {
    kind: 'photo',
    url: 'a',
    stage: 'plan',
    caption: '',
  }
  const done: ProjectMedia = {
    kind: 'photo',
    url: 'b',
    stage: 'done',
    caption: '',
  }
  it('leads with the plan while funding and the finished work once complete', () => {
    expect(coverMedia({ media: [done, plan], status: 'funding' })).toBe(plan)
    expect(coverMedia({ media: [plan, done], status: 'complete' })).toBe(done)
    expect(coverMedia({ media: [done], status: 'funding' })).toBe(done)
    expect(coverMedia({ media: [], status: 'funding' })).toBeNull()
  })
})
