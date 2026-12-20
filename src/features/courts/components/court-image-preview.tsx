import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { withCurrentUser } from '@/shared/auth/require-user'
import { useAuth } from '@/shared/auth/use-auth'
import { SectionLoadingState } from '@/shared/components/page-state'
import { courtImagesApi } from '../image-api'
import { hasDirectImageUrl, imageSources } from '../image-sources'
import type { CourtImage } from '../types'

interface Props {
  courtId: string
  image: CourtImage
  alt: string
  sizes?: string
}

export function CourtImagePreview({ sizes = '400px', ...props }: Props) {
  if (hasDirectImageUrl(props.image)) {
    return (
      <img
        {...imageSources(props.image, 'thumbnail')}
        sizes={sizes}
        alt={props.alt}
        loading="lazy"
        decoding="async"
      />
    )
  }
  return <PrivateImagePreview {...props} />
}

function PrivateImagePreview({ courtId, image, alt }: Props) {
  const auth = useAuth()
  const query = useQuery({
    queryKey: ['owned-image', auth.user?.id, courtId, image.id],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => courtImagesApi.content(courtId, image.id, signal)),
    enabled: Boolean(auth.user?.id),
    staleTime: 30_000,
  })
  const imageRef = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!query.data || !imageRef.current) return
    const url = URL.createObjectURL(query.data)
    const element = imageRef.current
    element.src = url
    return () => {
      element.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }, [query.data])
  if (query.isError) return <p role="alert">Chưa xem được ảnh.</p>
  return (
    <>
      {query.isPending && <SectionLoadingState label="Đang tải ảnh…" />}
      <img ref={imageRef} hidden={!query.data} alt={alt} decoding="async" />
    </>
  )
}
