import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, Pencil, Star, Trash2 } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { courtImagesApi } from '@/features/courts/image-api'
import type { CourtImage } from '@/features/courts/types'
import { withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  SectionLoadingState,
  Modal,
  toast,
} from '@/shared/components'
import { ImageUploader } from '@/shared/uploads/image-uploader'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { CourtWorkspaceTabs } from '../components/court-workspace-tabs'
import { PublishCourtButton } from '../components/publish-court-button'
import { courtStatusBadgeMap } from '../court-form'
import { useOwnedCourt } from '../queries'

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
      {query.isPending && <SectionLoadingState label="Đang tải ảnh…" />}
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
  const [deleteTarget, setDeleteTarget] = useState<CourtImage | null>(null)
  const courtQuery = useOwnedCourt(id)

  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => withCurrentUser(auth.user?.id, () => courtImagesApi.list(id, signal)),
  })

  usePageLoading(query.isLoading || courtQuery.isLoading)

  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: ['provider-courts'] }),
      client.invalidateQueries({ queryKey: ['provider-court', auth.user?.id, id] }),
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
    onSuccess: async (_data, variables) => {
      await refresh()
      if (variables.action === 'cover') {
        toast.success('Đã đặt ảnh đại diện')
      } else {
        toast.success('Đã xóa ảnh khỏi sân')
        setDeleteTarget(null)
      }
    },
  })

  return (
    <section className="provider-stack" aria-label="Quản lý ảnh sân">
      <div>
        <Link to="/provider/courts" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> Quay lại danh sách sân
        </Link>
      </div>
      <div className="provider-header">
        <div className="page-heading">
          <p className="eyebrow">QUẢN LÝ SÂN</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>
              {courtQuery.data ? courtQuery.data.name : 'Ảnh sân'} (
              {query.data ? `${query.data.length}/10 ảnh` : '…'})
            </h1>
            {courtQuery.data && (
              <Badge variant={courtStatusBadgeMap[courtQuery.data.status].variant} size="sm" dot>
                {courtStatusBadgeMap[courtQuery.data.status].label}
              </Badge>
            )}
          </div>
          <p className="muted">Tối đa 10 ảnh. Ảnh của sân nháp chỉ chủ sân được xem.</p>
        </div>
        <div className="provider-header-actions">
          {courtQuery.data && <PublishCourtButton court={courtQuery.data} />}
          <Link className="button button-secondary" to={`/provider/courts/${id}/edit`}>
            <Pencil size={16} aria-hidden="true" /> Chỉnh sửa thông tin
          </Link>
          {courtQuery.data?.status === 'ACTIVE' && (
            <Link className="button button-outline" to={`/courts/${id}`}>
              <ExternalLink size={16} aria-hidden="true" /> Xem trang công khai
            </Link>
          )}
        </div>
      </div>

      <CourtWorkspaceTabs courtId={id} imageCount={query.data?.length} />

      {query.isPending && <SectionLoadingState label="Đang tải thư viện ảnh…" />}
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
              toast.success('Đã thêm ảnh mới cho sân')
            }}
          />
          {query.data.length >= 10 && (
            <p role="status" className="muted">
              Sân đã có đủ 10 ảnh. Xóa một ảnh để thêm ảnh mới.
            </p>
          )}
          {change.isError && <ErrorState error={change.error} />}
          {query.data.length > 0 ? (
            <div className="managed-gallery">
              {query.data.map((image) => (
                <article className="managed-image" key={image.id}>
                  <Preview courtId={id} image={image} />
                  {image.cover && (
                    <div style={{ marginTop: 10 }}>
                      <Badge
                        variant="success"
                        size="sm"
                        icon={<Star size={12} aria-hidden="true" />}
                      >
                        Ảnh đại diện
                      </Badge>
                    </div>
                  )}
                  <div className="upload-actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={image.cover || change.isPending}
                      onClick={() => change.mutate({ imageId: image.id, action: 'cover' })}
                    >
                      Đặt làm đại diện
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={change.isPending}
                      onClick={() => setDeleteTarget(image)}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Xóa ảnh
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Sân chưa có ảnh"
              description="Tải lên ít nhất 1 ảnh PNG hoặc JPEG để người chơi dễ hình dung sân của bạn."
            />
          )}
        </>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        variant="danger"
        size="sm"
        title="Xóa ảnh sân"
        description="Bạn có chắc chắn muốn xóa ảnh này khỏi sân? Thao tác không thể hoàn tác."
        loading={change.isPending}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={change.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Hủy
            </Button>
            <Button
              variant="danger"
              busy={change.isPending}
              onClick={() => {
                if (deleteTarget) change.mutate({ imageId: deleteTarget.id, action: 'delete' })
              }}
            >
              Xóa ảnh
            </Button>
          </>
        }
      >
        <p className="muted" style={{ fontSize: '0.86rem' }}>
          {deleteTarget?.cover
            ? 'Lưu ý: Đây đang là ảnh đại diện của sân. Sau khi xóa, bạn nên chọn ảnh đại diện mới.'
            : 'Ảnh sẽ bị gỡ khỏi thư viện hiển thị của sân.'}
        </p>
      </Modal>
    </section>
  )
}
