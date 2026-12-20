import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as apiClient from '@/shared/api/client'
import { session } from '@/shared/auth/session'
import { sportsAdminApi } from '@/features/sports/sports-api'
import { CourtImagePreview } from './components/court-image-preview'
import { courtImagesApi } from './image-api'
import { imageSources } from './image-sources'
import { courtImageSchema } from './schemas'
import type { CourtImage } from './types'

const variant = (width: number) => ({
  url: `https://cdn.example.com/court-${width}.jpg`,
  width,
  height: width * 0.75,
  sizeBytes: width * 10,
  contentType: 'image/jpeg',
})
const image: CourtImage = {
  id: 'image-id',
  url: variant(1600).url,
  cover: true,
  displayOrder: 0,
  variants: { thumbnail: variant(400), card: variant(800), detail: variant(1600) },
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  session.clear()
})

describe('optimized image API integration', () => {
  it('preserves rendition metadata through gallery API parsing', async () => {
    vi.spyOn(apiClient, 'apiRequest').mockResolvedValue([image])
    expect(await courtImagesApi.list('court-id')).toEqual([image])
  })

  it('keeps old responses without variants compatible', () => {
    const legacy = {
      id: 'legacy',
      url: '/api/v1/courts/c/images/i/content',
      cover: true,
      displayOrder: 0,
    }
    expect(courtImageSchema.parse(legacy)).toEqual(legacy)
    expect(imageSources(legacy, 'card').srcSet).toBeUndefined()
    expect(imageSources(legacy, 'card').src).toContain(legacy.url)
  })

  it('uses actual widths for portrait renditions and removes duplicate descriptors', () => {
    const portrait = variant(300)
    expect(
      imageSources(
        { ...image, variants: { thumbnail: portrait, card: portrait, detail: variant(600) } },
        'thumbnail',
      ),
    ).toMatchObject({
      src: portrait.url,
      width: 300,
      srcSet: `${portrait.url} 300w, ${variant(600).url} 600w`,
    })
  })

  it('displays CDN previews without requesting read access or creating a Blob', () => {
    const content = vi.spyOn(courtImagesApi, 'content')
    render(<CourtImagePreview courtId="court-id" image={image} alt="Ảnh sân" sizes="240px" />)
    expect(screen.getByRole('img')).toHaveAttribute('src', variant(400).url)
    expect(screen.getByRole('img')).toHaveAttribute(
      'srcset',
      `${variant(400).url} 400w, ${variant(800).url} 800w, ${variant(1600).url} 1600w`,
    )
    expect(screen.getByRole('img')).toHaveAttribute('sizes', '240px')
    expect(content).not.toHaveBeenCalled()
  })

  it('retains authenticated Blob loading and cleanup for private/legacy images', async () => {
    session.apply({
      accessToken: 'access',
      refreshToken: 'refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'provider@example.com',
        fullName: 'Provider',
        phone: null,
        status: 'ACTIVE',
        roles: ['PROVIDER'],
        permissions: [],
      },
    })
    const create = vi.fn(() => 'blob:preview')
    const revoke = vi.fn()
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = create
        static revokeObjectURL = revoke
      },
    )
    const content = vi.spyOn(courtImagesApi, 'content').mockResolvedValue(new Blob(['image']))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = render(
      <QueryClientProvider client={client}>
        <CourtImagePreview
          courtId="court-id"
          image={{
            ...image,
            url: '/api/v1/provider/courts/c/images/i/content',
            variants: undefined,
          }}
          alt="Ảnh riêng"
        />
      </QueryClientProvider>,
    )
    await waitFor(() =>
      expect(screen.getByAltText('Ảnh riêng')).toHaveAttribute('src', 'blob:preview'),
    )
    expect(content).toHaveBeenCalledWith('court-id', 'image-id', expect.any(AbortSignal))
    view.unmount()
    expect(revoke).toHaveBeenCalledWith('blob:preview')
    client.clear()
  })

  it('uses sport CDN URLs directly instead of treating them as JSON API routes', async () => {
    const request = vi.spyOn(apiClient, 'apiRequest')
    expect(
      await sportsAdminApi.image(variant(400).url, 'admin', new AbortController().signal),
    ).toBe(variant(400).url)
    expect(request).not.toHaveBeenCalled()
  })

  it('still resolves legacy admin sport image access routes', async () => {
    const request = vi
      .spyOn(apiClient, 'apiRequest')
      .mockResolvedValue({ url: 'https://bucket.r2.cloudflarestorage.com/key?signature=test' })
    await sportsAdminApi.image(
      '/api/v1/admin/sports/s/image/u',
      'admin',
      new AbortController().signal,
    )
    expect(request).toHaveBeenCalledWith(
      '/admin/sports/s/image/u',
      expect.objectContaining({ expectedUserId: 'admin' }),
    )
  })
})
