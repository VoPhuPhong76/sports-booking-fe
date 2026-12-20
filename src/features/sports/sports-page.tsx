import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { ImageUploader } from '@/shared/uploads/image-uploader'
import { sportsAdminApi, sportStatus, type ManagedSport } from './sports-api'
import { defaultSportImages } from './default-sport-images'

const labels = { ACTIVE: 'Đang hoạt động', INACTIVE: 'Ngừng hoạt động' }

function SportImage({
  path,
  userId,
  large = false,
}: {
  path: string
  userId: string
  large?: boolean
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const image = useQuery({
    queryKey: ['managed-sport-image', userId, path],
    queryFn: ({ signal }) => sportsAdminApi.image(path, userId, signal),
    staleTime: 30_000,
    gcTime: 30_000,
  })

  if (image.isError || (image.data && image.data === failedUrl))
    return (
      <Button
        variant="ghost"
        onClick={() => {
          setFailedUrl(undefined)
          void image.refetch()
        }}
      >
        Tải lại ảnh
      </Button>
    )
  if (!image.data) return <span>Đang tải ảnh…</span>
  return (
    <img
      src={image.data}
      alt={large ? 'Ảnh đại diện hiện tại' : ''}
      width={large ? 160 : 56}
      height={large ? 100 : 40}
      style={{ objectFit: 'cover', borderRadius: 6 }}
      loading={large ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailedUrl(image.data)}
    />
  )
}

function SportForm({
  sport,
  userId,
  onSaved,
  onClose,
  focusPhoto = false,
}: {
  sport?: ManagedSport
  userId: string
  onSaved: (sport: ManagedSport) => Promise<void>
  onClose: () => void
  focusPhoto?: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const photoHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const target = focusPhoto ? photoHeading.current : heading.current
    target?.focus()
  }, [focusPhoto])
  const [message, setMessage] = useState('')
  const save = useMutation({
    mutationFn: (fields: Parameters<typeof sportsAdminApi.create>[0]) =>
      sport
        ? sportsAdminApi.update(sport.id, fields, userId)
        : sportsAdminApi.create(fields, userId),
    onSuccess: async (saved) => {
      setMessage('Đã lưu môn thể thao.')
      await onSaved(saved)
    },
  })

  const removeImage = useMutation({
    mutationFn: (id: string) => sportsAdminApi.update(id, { removeImage: true }, userId),
    onSuccess: async (saved) => {
      setMessage('Đã gỡ ảnh đại diện.')
      await onSaved(saved)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = String(form.get('code') ?? '').trim()
    const name = String(form.get('name') ?? '').trim()
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$/.test(code) || !name) {
      setMessage('Nhập tên và mã môn hợp lệ. Mã chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.')
      return
    }
    setMessage('')
    save.mutate({
      code,
      name,
      description: String(form.get('description') ?? '').trim(),
      status: sportStatus.parse(form.get('status')),
    })
  }

  return (
    <section
      className="content-panel identity-stack"
      aria-label={sport ? 'Chỉnh sửa môn' : 'Tạo môn'}
    >
      <h2 tabIndex={-1} ref={heading}>
        {sport ? 'Chỉnh sửa môn' : 'Tạo môn thể thao'}
      </h2>
      <form className="identity-stack admin-sport-form" onSubmit={submit}>
        <label className="form-field">
          Mã môn
          <input name="code" required maxLength={30} defaultValue={sport?.code} />
        </label>
        <label className="form-field">
          Tên môn
          <input name="name" required maxLength={100} defaultValue={sport?.name} />
        </label>
        <label className="form-field">
          Mô tả
          <textarea name="description" maxLength={255} defaultValue={sport?.description ?? ''} />
        </label>
        <label className="form-field">
          Trạng thái
          <select name="status" defaultValue={sport?.status ?? 'ACTIVE'}>
            <option value="ACTIVE">{labels.ACTIVE}</option>
            <option value="INACTIVE">{labels.INACTIVE}</option>
          </select>
        </label>
        <div className="identity-actions">
          <Button type="submit" disabled={save.isPending || removeImage.isPending}>
            {sport ? 'Lưu thay đổi' : 'Tạo môn'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
            Đóng
          </Button>
        </div>
      </form>
      {message && <p role="status">{message}</p>}
      {save.isError && <ErrorState title="Chưa lưu được môn" error={save.error} />}
      {sport && (
        <>
          <h3 tabIndex={-1} ref={photoHeading}>
            Ảnh đại diện
          </h3>
          {!sport.imageUrl && <p className="muted">Chưa tải ảnh riêng cho môn này.</p>}
          {sport.imageUrl && (
            <div className="identity-stack">
              <SportImage path={sport.imageUrl} userId={userId} large />
              <div>
                <Button
                  variant="secondary"
                  disabled={removeImage.isPending || save.isPending}
                  onClick={() => removeImage.mutate(sport.id)}
                >
                  Gỡ ảnh
                </Button>
              </div>
            </div>
          )}
          <ImageUploader
            scope={{ purpose: 'SPORT_IMAGE', resourceId: sport.id }}
            disabled={removeImage.isPending || save.isPending}
            onUploaded={async ({ uploadId }) => {
              await onSaved(await sportsAdminApi.update(sport.id, { uploadId }, userId))
            }}
          />
          {removeImage.isError && <ErrorState title="Chưa gỡ được ảnh" error={removeImage.error} />}
        </>
      )}
      {!sport && <p className="muted">Sau khi tạo môn, bạn có thể tải ảnh đại diện.</p>}
    </section>
  )
}

function SportsPage({ userId }: { userId: string }) {
  const client = useQueryClient()
  const [selection, setSelection] = useState<string | null>(null)
  const [focusPhoto, setFocusPhoto] = useState(false)
  const [filters, setFilters] = useState({ keyword: '', status: '' })
  const list = useQuery({
    queryKey: ['admin-sports', userId, filters],
    queryFn: ({ signal }) => sportsAdminApi.list(filters.keyword, filters.status, userId, signal),
  })
  const detailKey = ['admin-sport', userId, selection]
  usePageLoading(list.isLoading)
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: ({ signal }) => sportsAdminApi.detail(selection ?? '', userId, signal),
    enabled: Boolean(selection),
  })

  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['admin-sports', userId] }),
      client.invalidateQueries({ queryKey: ['sports'] }),
      client.invalidateQueries({ queryKey: ['courts'] }),
      client.invalidateQueries({ queryKey: ['court'] }),
      client.invalidateQueries({ queryKey: ['provider-courts'] }),
      client.invalidateQueries({ queryKey: ['court-recommendations'] }),
    ])
  }

  async function onSaved(sport: ManagedSport) {
    client.setQueryData(['admin-sport', userId, sport.id], sport)
    setSelection((current) => (current === '' ? sport.id : current))
    await refresh()
  }

  const remove = useMutation({
    mutationFn: (id: string) => sportsAdminApi.remove(id, userId),
    onSuccess: async (_, id) => {
      setSelection((current) => (current === id ? null : current))
      client.removeQueries({ queryKey: ['admin-sport', userId, id] })
      await refresh()
    },
  })

  return (
    <section className="identity-stack admin-sports">
      <div className="identity-heading admin-sport-heading">
        <h1>Môn thể thao</h1>
        <Button
          onClick={() => {
            setFocusPhoto(false)
            setSelection('')
          }}
        >
          Thêm môn
        </Button>
      </div>
      {selection === '' && (
        <SportForm key="new" userId={userId} onSaved={onSaved} onClose={() => setSelection(null)} />
      )}
      {selection && (
        <>
          {detail.isPending && <SectionLoadingState label="Đang tải môn thể thao…" />}
          {detail.isError && (
            <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
          )}
          {detail.data && (
            <SportForm
              key={selection}
              sport={detail.data}
              userId={userId}
              onSaved={onSaved}
              onClose={() => setSelection(null)}
              focusPhoto={focusPhoto}
            />
          )}
        </>
      )}
      <form
        className="admin-filter"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          setFilters({
            keyword: String(form.get('keyword') ?? '').trim(),
            status: String(form.get('status') ?? ''),
          })
        }}
      >
        <label className="form-field">
          Tên hoặc mã môn
          <input name="keyword" maxLength={100} />
        </label>
        <label className="form-field">
          Lọc trạng thái
          <select name="status">
            <option value="">Tất cả</option>
            <option value="ACTIVE">{labels.ACTIVE}</option>
            <option value="INACTIVE">{labels.INACTIVE}</option>
          </select>
        </label>
        <Button type="submit" variant="secondary">
          Lọc danh mục
        </Button>
      </form>
      {remove.isError && <ErrorState title="Chưa xóa được môn" error={remove.error} />}
      {list.isPending && <SectionLoadingState label="Đang tải danh mục môn thể thao…" />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && (
        <EmptyState title="Không tìm thấy môn" description="Thử đổi từ khóa hoặc trạng thái." />
      )}
      {Boolean(list.data?.length) && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Danh mục môn thể thao">
          <table>
            <thead>
              <tr>
                <th>Ảnh</th>
                <th>Mã</th>
                <th>Tên môn</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.map((sport) => (
                <tr key={sport.id}>
                  <td>
                    <div className="sport-photo-cell">
                      {sport.imageUrl ? (
                        <SportImage key={sport.imageUrl} path={sport.imageUrl} userId={userId} />
                      ) : (
                        defaultSportImages[sport.code] && (
                          <img
                            src={defaultSportImages[sport.code]}
                            alt="Ảnh mặc định"
                            width={56}
                            height={40}
                          />
                        )
                      )}
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => {
                          setFocusPhoto(true)
                          setSelection(sport.id)
                        }}
                        aria-label={`${sport.imageUrl ? 'Đổi' : 'Thêm'} ảnh ${sport.name}`}
                      >
                        {sport.imageUrl ? 'Đổi ảnh' : 'Thêm ảnh'}
                      </button>
                    </div>
                  </td>
                  <td>{sport.code}</td>
                  <td>{sport.name}</td>
                  <td>
                    <span className={'badge ' + sport.status.toLowerCase()}>
                      {labels[sport.status]}
                    </span>
                  </td>
                  <td>
                    <div className="identity-actions">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setFocusPhoto(false)
                          setSelection(sport.id)
                        }}
                        aria-label={'Sửa ' + sport.name}
                      >
                        Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={remove.isPending}
                        aria-label={'Xóa ' + sport.name}
                        onClick={() => {
                          if (window.confirm('Xóa môn ' + sport.name + ' khỏi danh mục?'))
                            remove.mutate(sport.id)
                        }}
                      >
                        Xóa
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function Component() {
  const { user } = useAuth()
  return user && <SportsPage key={session.getSessionId() + ':' + user.id} userId={user.id} />
}
