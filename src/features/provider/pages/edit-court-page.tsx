import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  ImagePlus,
  MapPin,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { courtImagesApi } from '@/features/courts/image-api'
import { useSports } from '@/features/courts/queries'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import type { Court, CourtImage, CourtLocation, Sport } from '@/features/courts/types'
import { CourtLocationEditor } from '@/features/courts/components/court-location'
import { ApiError } from '@/shared/api/errors'
import { withCurrentUser } from '@/shared/auth/require-user'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  SectionLoadingState,
  Select,
  Textarea,
  toast,
} from '@/shared/components'
import { CourtAmenitiesEditor } from '../components/court-amenities-editor'
import { CourtWorkspaceTabs } from '../components/court-workspace-tabs'
import { PublishCourtButton } from '../components/publish-court-button'
import { COURT_LIMITS, courtStatusBadgeMap, validateCourtFields } from '../court-form'
import { useOwnedCourt, useUpdateCourt } from '../queries'

type CourtDraft = {
  location: CourtLocation | null
  version: number | undefined
  sportId: string
  name: string
  address: string
  city: string
  ward: string
  description: string
  amenities: string[]
  rules: string
}

function toDraft(court: Court): CourtDraft {
  return {
    location: court.location ?? null,
    version: court.version,
    sportId: court.sportId,
    name: court.name,
    address: court.address,
    city: court.city,
    ward: court.ward ?? '',
    description: court.description ?? '',
    amenities: court.amenities,
    rules: court.rules ?? '',
  }
}

function CoverThumbnail({
  courtId,
  courtName,
  image,
}: {
  courtId: string
  courtName: string
  image?: CourtImage
}) {
  const auth = useAuth()
  const imageRef = useRef<HTMLImageElement>(null)
  const query = useQuery({
    queryKey: ['owned-image', auth.user?.id, courtId, image?.id],
    queryFn: ({ signal }) =>
      withCurrentUser(auth.user?.id, () => courtImagesApi.content(courtId, image!.id, signal)),
    enabled: Boolean(image?.id && auth.user?.id),
    staleTime: 30_000,
    retry: false,
  })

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

  return (
    <div className="provider-summary-cover">
      {image && query.data ? (
        <img ref={imageRef} alt={`Ảnh đại diện ${courtName}`} />
      ) : (
        <div className="provider-summary-placeholder">
          <MapPin size={24} aria-hidden="true" />
          <span>{image ? 'Ảnh đại diện sân' : 'Chưa có ảnh đại diện'}</span>
        </div>
      )}
    </div>
  )
}

export function Component() {
  const { id = '' } = useParams()
  const auth = useAuth()
  return (
    <EditCourtPage key={session.getSessionId() + ':' + auth.user?.id + ':' + id} courtId={id} />
  )
}

function EditCourtPage({ courtId }: { courtId: string }) {
  const courtQuery = useOwnedCourt(courtId)
  const sportsQuery = useSports()
  usePageLoading(courtQuery.isLoading || sportsQuery.isLoading)

  return (
    <section className="provider-stack" aria-label="Chỉnh sửa thông tin sân">
      <div>
        <Link to="/provider/courts" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> Quay lại danh sách sân
        </Link>
      </div>

      {courtQuery.isPending && <SectionLoadingState label="Đang tải thông tin sân…" />}
      {courtQuery.isError && (
        <ErrorState
          title="Chưa tải được thông tin sân"
          error={courtQuery.error}
          onRetry={() => void courtQuery.refetch()}
        />
      )}

      {courtQuery.data && (
        <EditCourtForm
          key={courtQuery.data.id}
          court={courtQuery.data}
          sports={sportsQuery.data ?? []}
          sportsLoading={sportsQuery.isPending}
          sportsError={sportsQuery.isError ? sportsQuery.error : undefined}
          onRetrySports={() => void sportsQuery.refetch()}
          onReloadCourt={async () => {
            const result = await courtQuery.refetch()
            return result.data
          }}
        />
      )}
    </section>
  )
}

function EditCourtForm({
  court,
  sports,
  sportsLoading,
  sportsError,
  onRetrySports,
  onReloadCourt,
}: {
  court: Court
  sports: Sport[]
  sportsLoading: boolean
  sportsError?: unknown
  onRetrySports: () => void
  onReloadCourt: () => Promise<Court | undefined>
}) {
  const update = useUpdateCourt(court.id)

  const [draft, setDraft] = useState<CourtDraft | null>(null)
  const [validationError, setValidationError] = useState('')
  const [reloadingLatest, setReloadingLatest] = useState(false)

  const form = draft ?? toDraft(court)
  const {
    location,
    version: trackedVersion,
    sportId,
    name,
    address,
    city,
    ward,
    description,
    amenities,
    rules,
  } = form

  const sportOptions = useMemo(() => {
    const list = sports.map((sport) => ({ value: sport.id, label: sport.name }))
    if (!list.some((item) => item.value === court.sportId)) {
      list.unshift({
        value: court.sportId,
        label: `${court.sportName} (hiện tại)`,
      })
    }
    return list
  }, [sports, court.sportId, court.sportName])

  const selectedSportName =
    sportOptions.find((item) => item.value === sportId)?.label ?? court.sportName
  const statusInfo = courtStatusBadgeMap[court.status]
  const coverImage = court.images.find((item) => item.cover) ?? court.images[0]
  const serverFieldErrors = update.error instanceof ApiError ? update.error.fieldErrors : undefined
  const isVersionConflict =
    update.error instanceof ApiError && update.error.code === 'OPTIMISTIC_LOCK_CONFLICT'

  const isDirty =
    draft !== null &&
    (sportId !== court.sportId ||
      name !== court.name ||
      location?.latitude !== court.location?.latitude ||
      location?.longitude !== court.location?.longitude ||
      address !== court.address ||
      city !== court.city ||
      ward !== (court.ward ?? '') ||
      description !== (court.description ?? '') ||
      rules !== (court.rules ?? '') ||
      amenities.length !== court.amenities.length ||
      amenities.some((item, index) => item !== court.amenities[index]))

  function updateDraft(patch: Partial<Omit<CourtDraft, 'version'>>) {
    setDraft((prev) => ({ ...(prev ?? toDraft(court)), ...patch }))
  }

  function handleResetToBaseline() {
    setDraft(null)
    setValidationError('')
    update.reset()
  }

  async function handleReloadLatest() {
    if (reloadingLatest) return
    setReloadingLatest(true)
    try {
      const fresh = await onReloadCourt()
      if (fresh) {
        setDraft(null)
        setValidationError('')
        update.reset()
        toast.info('Đã tải lại thông tin mới nhất của sân')
      }
    } finally {
      setReloadingLatest(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (update.isPending || reloadingLatest) return

    if (typeof trackedVersion !== 'number' || trackedVersion < 0) {
      setValidationError('Thiếu thông tin phiên bản của sân. Vui lòng tải lại dữ liệu mới nhất.')
      return
    }

    const validated = validateCourtFields({
      sportId,
      name,
      address,
      city,
      ward,
      description,
      amenities,
      rules,
    })
    if (!validated.ok) {
      setValidationError(validated.error)
      return
    }

    setValidationError('')
    try {
      const updated = await update.mutateAsync({
        version: trackedVersion,
        ...validated.normalized,
        ...(location !== (court.location ?? null) && {
          location: location ?? { latitude: null, longitude: null },
        }),
      })
      setDraft(null)
      toast.success('Đã cập nhật thông tin sân', updated.name)
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === 'SPORT_INACTIVE' || error.code === 'SPORT_NOT_FOUND')
      ) {
        onRetrySports()
      }
    }
  }

  return (
    <>
      <div className="provider-header">
        <div className="page-heading">
          <p className="eyebrow">QUẢN LÝ SÂN</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>{name.trim() || court.name}</h1>
            <Badge variant={statusInfo.variant} size="sm" dot>
              {statusInfo.label}
            </Badge>
            {isDirty && (
              <Badge variant="info" size="sm">
                Có thay đổi chưa lưu
              </Badge>
            )}
          </div>
          <p className="muted">
            Cập nhật thông tin cơ bản, địa điểm, mô tả, tiện ích và nội quy của sân.
          </p>
        </div>
        <div className="provider-header-actions">
          <PublishCourtButton court={court} />
          <Link className="button button-secondary" to={`/provider/courts/${court.id}/images`}>
            <ImagePlus size={16} aria-hidden="true" /> Quản lý ảnh ({court.images.length}/10)
          </Link>
          {court.status === 'ACTIVE' && (
            <Link className="button button-outline" to={`/courts/${court.id}`}>
              <ExternalLink size={16} aria-hidden="true" /> Xem trang công khai
            </Link>
          )}
        </div>
      </div>

      <CourtWorkspaceTabs courtId={court.id} imageCount={court.images.length} />

      <div className="provider-edit-grid">
        <Card>
          <CardHeader>
            <CardTitle>Chỉnh sửa thông tin sân</CardTitle>
            <CardDescription>
              Các trường có dấu * là bắt buộc. Dữ liệu sẽ đồng bộ ngay với hồ sơ sân.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="provider-stack"
              noValidate
              onSubmit={(event) => void handleSubmit(event)}
            >
              <div className="provider-form-section">
                <h2 className="provider-form-section-title">1. Thông tin cơ bản</h2>
                <Select
                  label="Môn thể thao"
                  required
                  loading={sportsLoading}
                  placeholder="Chọn môn thể thao"
                  value={sportId}
                  disabled={update.isPending}
                  error={serverFieldErrors?.sportId}
                  onValueChange={(nextSportId) => updateDraft({ sportId: nextSportId })}
                  options={sportOptions}
                />
                {Boolean(sportsError) && (
                  <div className="provider-list-actions">
                    <span className="ds-error-text" role="alert">
                      Chưa tải được đầy đủ danh sách môn thể thao.
                    </span>
                    <Button type="button" size="sm" variant="secondary" onClick={onRetrySports}>
                      Tải lại môn thể thao
                    </Button>
                  </div>
                )}

                <Input
                  label="Tên sân"
                  required
                  maxLength={COURT_LIMITS.maxNameLength}
                  placeholder="VD: Sân cầu lông Thảo Điền"
                  value={name}
                  disabled={update.isPending}
                  error={serverFieldErrors?.name}
                  onChange={(event) => updateDraft({ name: event.target.value })}
                />
              </div>

              <div className="provider-form-section">
                <h2 className="provider-form-section-title">2. Địa điểm</h2>
                <Input
                  label="Địa chỉ"
                  required
                  maxLength={COURT_LIMITS.maxAddressLength}
                  placeholder="Số nhà, tên đường"
                  value={address}
                  disabled={update.isPending}
                  error={serverFieldErrors?.address}
                  onChange={(event) => updateDraft({ address: event.target.value })}
                />

                <div className="provider-form-grid">
                  <Input
                    label="Thành phố"
                    required
                    maxLength={COURT_LIMITS.maxCityLength}
                    placeholder="VD: TP. Hồ Chí Minh"
                    value={city}
                    disabled={update.isPending}
                    error={serverFieldErrors?.city}
                    onChange={(event) => updateDraft({ city: event.target.value })}
                  />
                  <Input
                    label="Phường / Xã"
                    maxLength={COURT_LIMITS.maxWardLength}
                    placeholder="VD: Phường Thảo Điền"
                    value={ward}
                    disabled={update.isPending}
                    error={serverFieldErrors?.ward}
                    onChange={(event) => updateDraft({ ward: event.target.value })}
                  />
                </div>
                <CourtLocationEditor
                  location={location}
                  city={city}
                  disabled={update.isPending || reloadingLatest}
                  onChange={(point) => updateDraft({ location: point })}
                />
              </div>

              <div className="provider-form-section">
                <h2 className="provider-form-section-title">3. Mô tả, tiện ích & nội quy</h2>
                <Textarea
                  label="Mô tả sân"
                  rows={4}
                  placeholder="Giới thiệu mặt sân, hệ thống đèn, không gian và điểm nổi bật…"
                  value={description}
                  disabled={update.isPending}
                  error={serverFieldErrors?.description}
                  onChange={(event) => updateDraft({ description: event.target.value })}
                />

                <CourtAmenitiesEditor
                  amenities={amenities}
                  disabled={update.isPending}
                  serverError={serverFieldErrors?.amenities}
                  onAdd={(value) => {
                    setDraft((prev) => {
                      const current = prev ?? toDraft(court)
                      if (
                        current.amenities.includes(value) ||
                        current.amenities.length >= COURT_LIMITS.maxAmenities
                      ) {
                        return current
                      }
                      return { ...current, amenities: [...current.amenities, value] }
                    })
                  }}
                  onRemove={(value) => {
                    setDraft((prev) => {
                      const current = prev ?? toDraft(court)
                      return {
                        ...current,
                        amenities: current.amenities.filter((item) => item !== value),
                      }
                    })
                  }}
                />

                <Textarea
                  label="Nội quy sân"
                  rows={4}
                  maxLength={COURT_LIMITS.maxRulesLength}
                  showCount
                  placeholder="VD: Mang giày thể thao đế bằng, đến trước giờ chơi 10 phút…"
                  value={rules}
                  disabled={update.isPending}
                  error={serverFieldErrors?.rules}
                  onChange={(event) => updateDraft({ rules: event.target.value })}
                />
              </div>

              {validationError && (
                <p className="ds-error-text" role="alert">
                  {validationError}
                </p>
              )}

              {update.isError && (
                <div className="provider-stack">
                  <ErrorState title="Chưa cập nhật được sân" error={update.error} />
                  {isVersionConflict && (
                    <div className="provider-list-actions">
                      <Button
                        type="button"
                        variant="secondary"
                        busy={reloadingLatest}
                        onClick={() => void handleReloadLatest()}
                      >
                        <RefreshCw size={15} aria-hidden="true" /> Tải lại dữ liệu mới nhất
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="provider-form-footer">
                <div className="provider-list-actions">
                  <Button type="submit" busy={update.isPending} disabled={reloadingLatest}>
                    Lưu thay đổi
                  </Button>
                  {isDirty && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={update.isPending || reloadingLatest}
                      onClick={handleResetToBaseline}
                    >
                      <RotateCcw size={15} aria-hidden="true" /> Khôi phục
                    </Button>
                  )}
                  <Link className="button button-ghost" to="/provider/courts">
                    Quay lại
                  </Link>
                </div>
                {typeof trackedVersion === 'number' && (
                  <span className="muted" style={{ fontSize: '0.78rem' }}>
                    Phiên bản dữ liệu: v{trackedVersion}
                  </span>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <aside className="provider-edit-aside" aria-label="Tóm tắt hồ sơ sân">
          <Card variant="secondary">
            <CardHeader>
              <CardTitle>Tổng quan hồ sơ sân</CardTitle>
              <CardDescription>Xem nhanh thông tin hiển thị và mức độ hoàn thiện.</CardDescription>
            </CardHeader>
            <CardContent className="provider-stack">
              <CoverThumbnail
                courtId={court.id}
                courtName={name.trim() || court.name}
                image={coverImage}
              />

              <div className="provider-list-main">
                <strong style={{ fontSize: '1rem' }}>{name.trim() || 'Chưa đặt tên sân'}</strong>
                <span className="muted" style={{ fontSize: '0.84rem' }}>
                  {selectedSportName}
                </span>
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  {[address.trim(), ward.trim(), city.trim()].filter(Boolean).join(', ') ||
                    'Chưa có địa chỉ'}
                </span>
              </div>

              <ul className="provider-checklist" aria-label="Mức độ hoàn thiện thông tin">
                <li>
                  <span className="provider-checklist-label">
                    {court.images.length > 0 ? (
                      <CheckCircle2 size={15} color="var(--green)" aria-hidden="true" />
                    ) : (
                      <CircleDashed size={15} color="var(--muted)" aria-hidden="true" />
                    )}
                    Ảnh sân
                  </span>
                  <Badge variant={court.images.length > 0 ? 'outline' : 'warning'} size="sm">
                    {court.images.length}/10
                  </Badge>
                </li>
                <li>
                  <span className="provider-checklist-label">
                    {description.trim() ? (
                      <CheckCircle2 size={15} color="var(--green)" aria-hidden="true" />
                    ) : (
                      <CircleDashed size={15} color="var(--muted)" aria-hidden="true" />
                    )}
                    Mô tả sân
                  </span>
                  <span className="muted">{description.trim() ? 'Đã có' : 'Trống'}</span>
                </li>
                <li>
                  <span className="provider-checklist-label">
                    {amenities.length > 0 ? (
                      <CheckCircle2 size={15} color="var(--green)" aria-hidden="true" />
                    ) : (
                      <CircleDashed size={15} color="var(--muted)" aria-hidden="true" />
                    )}
                    Tiện ích
                  </span>
                  <span className="muted">{amenities.length} mục</span>
                </li>
                <li>
                  <span className="provider-checklist-label">
                    {rules.trim() ? (
                      <CheckCircle2 size={15} color="var(--green)" aria-hidden="true" />
                    ) : (
                      <CircleDashed size={15} color="var(--muted)" aria-hidden="true" />
                    )}
                    Nội quy sân
                  </span>
                  <span className="muted">{rules.trim() ? 'Đã có' : 'Trống'}</span>
                </li>
              </ul>

              <div className="provider-list-actions">
                <Link
                  className="button button-secondary button-sm"
                  to={`/provider/courts/${court.id}/images`}
                >
                  <ImagePlus size={15} aria-hidden="true" />{' '}
                  {court.images.length > 0 ? 'Chỉnh sửa ảnh' : 'Thêm ảnh'}
                </Link>
                <Link
                  className="button button-outline button-sm"
                  to={`/provider/courts/${court.id}/schedule`}
                >
                  <SlidersHorizontal size={15} aria-hidden="true" /> Lịch & Giá
                </Link>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  )
}
