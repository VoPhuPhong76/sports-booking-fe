import { assetUrl } from '@/shared/utils/assets'
import type { Court, CourtImage, ImageVariant } from './types'

export function coverImageSources(court: Court) {
  const cover = court.images.find((image) => image.cover)
  return cover ? imageSources(cover, 'card') : undefined
}

export function imageSources(image: CourtImage, preferred: 'thumbnail' | 'card' | 'detail') {
  const selected = image.variants?.[preferred]
  // Small originals can share a rendition; width descriptors must remain unique.
  const byWidth = new Map<number, ImageVariant>()
  for (const variant of Object.values(image.variants ?? {})) {
    if (variant && assetUrl(variant.url)) {
      const existing = byWidth.get(variant.width)
      if (!existing || variant.sizeBytes < existing.sizeBytes) byWidth.set(variant.width, variant)
    }
  }
  const srcSet = [...byWidth.values()]
    .sort((a, b) => a.width - b.width)
    .map((variant) => `${assetUrl(variant.url)} ${variant.width}w`)
    .join(', ')
  return {
    src: assetUrl(selected?.url ?? image.url),
    srcSet: srcSet || undefined,
    width: selected?.width,
    height: selected?.height,
  }
}

// CDN links are ready to display. Relative content routes still need API authorization.
export function hasDirectImageUrl(image: CourtImage) {
  return /^https?:\/\//i.test(image.url)
}
