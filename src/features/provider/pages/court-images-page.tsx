import { useEffect, useRef } from 'react'
import { withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { courtImagesApi } from '@/features/courts/image-api'
import type { CourtImage } from '@/features/courts/types'
import { useAuth } from '@/shared/auth/use-auth'
import { Button } from '@/shared/components/button'
import { ErrorState, LoadingState } from '@/shared/components/page-state'
import { ImageUploader } from '@/shared/uploads/image-uploader'

function Preview({ courtId, image }: { courtId: string; image: CourtImage }) {
  const auth = useAuth()
  const query = useQuery({
    queryKey: ['owned-image', auth.user?.id, courtId, image.id],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => courtImagesApi.content(courtId, image.id, signal)),
    staleTime: 30_000,
  })
  const imageRef = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!query.data || !imageRef.current) return
    const nextUrl = URL.createObjectURL(query.data)
    const element = imageRef.current
    element.src = nextUrl
    return () => {
      element.removeAttribute('src')
      URL.revokeObjectURL(nextUrl)
    }
  }, [query.data])
  if (query.isError) return <p role="alert">Chưa xem được ảnh.</p>
  return (
    <>
      {query.isPending && <LoadingState label="Đang tải ảnh…" />}
      <img ref={imageRef} hidden={!query.data} alt={image.cover ? 'Ảnh đại diện sân' : 'Ảnh sân'} />
    </>
  )
}

export function Component() {
  const { id = '' } = useParams()
  const auth = useAuth()
  return <CourtImages key={session.getSessionId() + ':' + auth.user?.id + ':' + id} />
}

function CourtImages() {
  const { id = '' } = useParams()
  const auth = useAuth()
  const client = useQueryClient()
  const key = ['owned-images', auth.user?.id, id]
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => withCurrentUser(auth.user?.id, () => courtImagesApi.list(id, signal)),
  })
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: ['provider-courts'] }),
      client.invalidateQueries({ queryKey: ['courts'] }),
      client.invalidateQueries({ queryKey: ['court', id] }),
    ])
  }
  const change = useMutation({
    mutationFn: ({ imageId, action }: { imageId: string; action: 'cover' | 'delete' }) =>
      withCurrentUser(auth.user?.id, () =>
        action === 'cover'
          ? courtImagesApi.cover(id, imageId).then(() => undefined)
          : courtImagesApi.remove(id, imageId),
      ),
    onSuccess: refresh,
  })
  return (
    <div className="container page-container">
      <Link to="/provider">← Sân của tôi</Link>
      <div className="page-heading">
        <p className="eyebrow">QUẢN LÝ SÂN</p>
        <h1>Ảnh sân</h1>
        <p className="muted">Tối đa 10 ảnh. Ảnh của sân nháp chỉ chủ sân được xem.</p>
      </div>
      {query.isPending && <LoadingState />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          <ImageUploader
            key={id}
            scope={{ purpose: 'COURT_IMAGE', resourceId: id }}
            disabled={query.data.length >= 10 || change.isPending}
            onUploaded={async (image) => {
              await withCurrentUser(auth.user?.id, () => courtImagesApi.attach(id, image.uploadId))
              await refresh()
            }}
          />
          {query.data.length >= 10 && (
            <p role="status">Sân đã có đủ 10 ảnh. Xóa một ảnh để thêm ảnh mới.</p>
          )}
          {change.isError && <ErrorState error={change.error} />}
          <div className="managed-gallery">
            {query.data.map((image) => (
              <article className="managed-image" key={image.id}>
                <Preview courtId={id} image={image} />
                {image.cover && <p className="badge">Ảnh đại diện</p>}
                <div className="upload-actions">
                  <Button
                    variant="secondary"
                    disabled={image.cover || change.isPending}
                    onClick={() => change.mutate({ imageId: image.id, action: 'cover' })}
                  >
                    Đặt làm đại diện
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={change.isPending}
                    onClick={() => {
                      if (window.confirm('Xóa ảnh này khỏi sân?'))
                        change.mutate({ imageId: image.id, action: 'delete' })
                    }}
                  >
                    Xóa ảnh
                  </Button>
                </div>
              </article>
            ))}
          </div>
          {!query.data.length && <p className="muted">Sân chưa có ảnh.</p>}
        </>
      )}
    </div>
  )
}
