import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { useSports } from '@/features/courts/queries'
import { ApiError } from '@/shared/api/errors'
import {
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
import { COURT_LIMITS, validateCourtFields } from '../court-form'
import { useCreateCourt } from '../queries'
import { usePageLoading } from '@/shared/hooks/use-page-loading'

export function Component() {
  const sports = useSports()
  const navigate = useNavigate()
  const create = useCreateCourt()
  usePageLoading(sports.isLoading)

  const [sportId, setSportId] = useState('')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [ward, setWard] = useState('')
  const [description, setDescription] = useState('')
  const [amenities, setAmenities] = useState<string[]>([])
  const [rules, setRules] = useState('')
  const [validationError, setValidationError] = useState('')

  const serverFieldErrors = create.error instanceof ApiError ? create.error.fieldErrors : undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (create.isPending) return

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
      const created = await create.mutateAsync(validated.normalized)
      toast.success(
        'Đã tạo sân nháp',
        'Bạn có thể tải ảnh, cấu hình giờ mở cửa & bảng giá trước khi công bố.',
      )
      await navigate(created ? `/provider/courts/${created.id}/images` : '/provider/courts')
    } catch {
      void sports.refetch()
    }
  }

  return (
    <section className="provider-stack" aria-label="Tạo sân mới">
      <div>
        <Link to="/provider/courts" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> Quay lại danh sách sân
        </Link>
      </div>
      <div className="page-heading">
        <p className="eyebrow">QUẢN LÝ SÂN</p>
        <h1>Tạo sân mới</h1>
        <p className="muted">
          Sân mới được tạo ở trạng thái bản nháp để bạn bổ sung hình ảnh, giờ mở cửa và bảng giá
          trước khi công bố.
        </p>
      </div>

      {sports.isPending && <SectionLoadingState label="Đang tải môn thể thao…" />}
      {sports.isError && <ErrorState error={sports.error} onRetry={() => void sports.refetch()} />}
      {sports.data?.length === 0 && (
        <p className="muted">Chưa có môn thể thao đang hoạt động để tạo sân.</p>
      )}
      {Boolean(sports.data?.length) && (
        <Card className="provider-form-card">
          <CardHeader>
            <CardTitle>Thông tin sân mới</CardTitle>
            <CardDescription>
              Các trường có dấu * là bắt buộc. Thông tin chi tiết có thể điền ngay hoặc bổ sung sau.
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
                  placeholder="Chọn môn thể thao"
                  value={sportId}
                  disabled={create.isPending}
                  error={serverFieldErrors?.sportId}
                  onValueChange={setSportId}
                  options={(sports.data ?? []).map((sport) => ({
                    value: sport.id,
                    label: sport.name,
                  }))}
                />
                <Input
                  label="Tên sân"
                  required
                  maxLength={COURT_LIMITS.maxNameLength}
                  placeholder="VD: Sân cầu lông Thảo Điền"
                  value={name}
                  disabled={create.isPending}
                  error={serverFieldErrors?.name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>

              <div className="provider-form-section">
                <h2 className="provider-form-section-title">2. Địa điểm</h2>
                <Input
                  label="Địa chỉ"
                  required
                  maxLength={COURT_LIMITS.maxAddressLength}
                  placeholder="Số nhà, đường"
                  value={address}
                  disabled={create.isPending}
                  error={serverFieldErrors?.address}
                  onChange={(event) => setAddress(event.target.value)}
                />
                <div className="provider-form-grid">
                  <Input
                    label="Thành phố"
                    required
                    maxLength={COURT_LIMITS.maxCityLength}
                    placeholder="VD: TP. Hồ Chí Minh"
                    value={city}
                    disabled={create.isPending}
                    error={serverFieldErrors?.city}
                    onChange={(event) => setCity(event.target.value)}
                  />
                  <Input
                    label="Phường / Xã"
                    maxLength={COURT_LIMITS.maxWardLength}
                    placeholder="VD: Phường Thảo Điền"
                    value={ward}
                    disabled={create.isPending}
                    error={serverFieldErrors?.ward}
                    onChange={(event) => setWard(event.target.value)}
                  />
                </div>
              </div>

              <div className="provider-form-section">
                <h2 className="provider-form-section-title">
                  3. Mô tả, tiện ích & nội quy (tùy chọn)
                </h2>
                <Textarea
                  label="Mô tả sân"
                  rows={3}
                  placeholder="Giới thiệu mặt sân, hệ thống đèn, không gian…"
                  value={description}
                  disabled={create.isPending}
                  error={serverFieldErrors?.description}
                  onChange={(event) => setDescription(event.target.value)}
                />
                <CourtAmenitiesEditor
                  amenities={amenities}
                  disabled={create.isPending}
                  serverError={serverFieldErrors?.amenities}
                  onAdd={(value) =>
                    setAmenities((prev) => (prev.includes(value) ? prev : [...prev, value]))
                  }
                  onRemove={(value) =>
                    setAmenities((prev) => prev.filter((item) => item !== value))
                  }
                />
                <Textarea
                  label="Nội quy sân"
                  rows={3}
                  maxLength={COURT_LIMITS.maxRulesLength}
                  showCount
                  placeholder="VD: Mang giày đế bằng, đến trước giờ chơi 10 phút…"
                  value={rules}
                  disabled={create.isPending}
                  error={serverFieldErrors?.rules}
                  onChange={(event) => setRules(event.target.value)}
                />
              </div>

              {validationError && (
                <p className="ds-error-text" role="alert">
                  {validationError}
                </p>
              )}
              {create.isError && <ErrorState title="Chưa tạo được sân" error={create.error} />}
              <div className="provider-list-actions">
                <Button type="submit" busy={create.isPending}>
                  Tạo sân nháp
                </Button>
                <Link className="button button-ghost" to="/provider/courts">
                  Hủy
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </section>
  )
}
