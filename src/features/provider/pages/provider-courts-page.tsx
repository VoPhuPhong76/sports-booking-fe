import { useMemo, useState } from 'react'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { Link, useNavigate } from 'react-router'
import {
  CalendarCheck2,
  Clock3,
  ExternalLink,
  ImagePlus,
  MapPin,
  MessageSquareText,
  MoreHorizontal,
  Pencil,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import type { Court } from '@/features/courts/types'
import { coverImageSources } from '@/features/courts/image-sources'
import {
  Badge,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  FilterPanel,
  RecordPagination,
  SearchBar,
  Select,
  type DataTableColumn,
} from '@/shared/components'
import { useFilterParams } from '@/shared/hooks/use-filter-params'
import { assetUrl } from '@/shared/utils/assets'
import { readPage } from '@/shared/utils/format'
import { PublishCourtButton } from '../components/publish-court-button'
import { useOwnedCourts } from '../queries'

const statusBadgeMap = {
  ACTIVE: { label: 'Đã công bố', variant: 'success' as const },
  DRAFT: { label: 'Bản nháp', variant: 'warning' as const },
  INACTIVE: { label: 'Ngừng hoạt động', variant: 'neutral' as const },
}

export function Component() {
  const navigate = useNavigate()
  const [params, setParams] = useFilterParams()
  const page = readPage(params.get('page'))
  const query = useOwnedCourts(page)
  usePageLoading(query.isLoading)

  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const filteredItems = useMemo(() => {
    const items = query.data?.items ?? []
    const needle = keyword.trim().toLowerCase()
    return items.filter((court) => {
      if (statusFilter && court.status !== statusFilter) return false
      if (!needle) return true
      return (
        court.name.toLowerCase().includes(needle) ||
        court.city.toLowerCase().includes(needle) ||
        court.sportName.toLowerCase().includes(needle) ||
        court.address.toLowerCase().includes(needle)
      )
    })
  }, [query.data, keyword, statusFilter])

  const activeChips = [
    ...(keyword.trim()
      ? [{ key: 'keyword', label: `Từ khóa: ${keyword.trim()}`, onRemove: () => setKeyword('') }]
      : []),
    ...(statusFilter
      ? [
          {
            key: 'status',
            label: `Trạng thái: ${statusBadgeMap[statusFilter as Court['status']].label}`,
            onRemove: () => setStatusFilter(''),
          },
        ]
      : []),
  ]

  const columns: DataTableColumn<Court>[] = [
    {
      key: 'name',
      header: 'Tên sân',
      mobileLabel: 'Sân',
      render: (court) => (
        <div className="provider-court-cell">
          {court.coverImageUrl ? (
            <img
              className="provider-court-thumb"
              src={assetUrl(court.coverImageUrl)}
              srcSet={coverImageSources(court)?.srcSet}
              sizes="48px"
              alt={court.name}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="provider-court-thumb" aria-hidden="true">
              <MapPin size={16} />
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <Link className="provider-court-link" to={`/provider/courts/${court.id}/edit`}>
              {court.name}
            </Link>
            <small className="muted" style={{ display: 'block' }}>
              {court.sportName}
            </small>
          </div>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Địa điểm',
      render: (court) => (
        <span>{[court.address, court.ward, court.city].filter(Boolean).join(', ')}</span>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (court) => {
        const info = statusBadgeMap[court.status]
        return (
          <Badge variant={info.variant} size="sm" dot>
            {info.label}
          </Badge>
        )
      },
    },
    {
      key: 'images',
      header: 'Ảnh sân',
      render: (court) => (
        <Badge variant={court.images.length > 0 ? 'outline' : 'warning'} size="sm">
          {court.images.length}/10 ảnh
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (court) => (
        <div className="provider-row-actions">
          {court.status === 'DRAFT' && (
            <PublishCourtButton court={court} size="sm" variant="primary" label="Công bố" />
          )}
          <Link
            className="button button-secondary button-sm"
            to={`/provider/courts/${court.id}/edit`}
            aria-label={`Sửa ${court.name}`}
          >
            <Pencil size={14} aria-hidden="true" /> Sửa
          </Link>
          <DropdownMenu size="sm">
            <DropdownMenuTrigger
              variant="outline"
              showChevron={false}
              aria-label={`Thao tác ${court.name}`}
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" width={230}>
              <DropdownMenuLabel>{court.name}</DropdownMenuLabel>
              <DropdownMenuItem
                icon={<Pencil size={15} aria-hidden="true" />}
                onSelect={() => navigate(`/provider/courts/${court.id}/edit`)}
              >
                Chỉnh sửa thông tin
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<ImagePlus size={15} aria-hidden="true" />}
                onSelect={() => navigate(`/provider/courts/${court.id}/images`)}
              >
                Quản lý ảnh ({court.images.length}/10)
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<SlidersHorizontal size={15} aria-hidden="true" />}
                onSelect={() => navigate(`/provider/courts/${court.id}/schedule`)}
              >
                Giờ mở cửa & bảng giá
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<Clock3 size={15} aria-hidden="true" />}
                onSelect={() => navigate(`/provider/schedule?courtId=${court.id}`)}
              >
                Lịch & khung giờ
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<MessageSquareText size={15} aria-hidden="true" />}
                onSelect={() => navigate(`/provider/reviews?courtId=${court.id}`)}
              >
                Đánh giá khách hàng
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<CalendarCheck2 size={15} aria-hidden="true" />}
                onSelect={() => navigate(`/provider/bookings?courtId=${court.id}`)}
              >
                Booking của sân
              </DropdownMenuItem>
              {court.status === 'ACTIVE' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    icon={<ExternalLink size={15} aria-hidden="true" />}
                    onSelect={() => navigate(`/courts/${court.id}`)}
                  >
                    Xem trang công khai
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ]

  return (
    <section className="provider-stack" aria-label="Quản lý sân của tôi">
      <div className="provider-header">
        <div className="page-heading">
          <p className="eyebrow">QUẢN LÝ SÂN</p>
          <h1>Sân của tôi</h1>
          <p className="muted">
            Quản lý thông tin sân, hình ảnh đại diện, lịch khung giờ và đánh giá cho từng sân.
          </p>
        </div>
        <div className="provider-header-actions">
          <Link className="button button-primary" to="/provider/courts/new">
            <Plus size={16} aria-hidden="true" /> Tạo sân mới
          </Link>
        </div>
      </div>

      <FilterPanel
        title="Tìm và lọc sân (trên trang hiện tại)"
        activeCount={activeChips.length}
        chips={activeChips}
        onReset={
          activeChips.length > 0
            ? () => {
                setKeyword('')
                setStatusFilter('')
              }
            : undefined
        }
      >
        <SearchBar
          embedded
          label="Tìm nhanh"
          placeholder="Tên sân, môn thể thao hoặc thành phố…"
          value={keyword}
          onValueChange={setKeyword}
          showSubmit={false}
        />
        <Select
          label="Trạng thái"
          value={statusFilter}
          onValueChange={setStatusFilter}
          options={[
            { value: '', label: 'Tất cả trạng thái' },
            { value: 'ACTIVE', label: 'Đã công bố' },
            { value: 'DRAFT', label: 'Bản nháp' },
            { value: 'INACTIVE', label: 'Ngừng hoạt động' },
          ]}
        />
      </FilterPanel>

      {query.data && (
        <p className="muted" role="status" style={{ fontSize: '0.86rem' }}>
          Hiển thị {filteredItems.length} / {query.data.pagination.totalElements} sân
        </p>
      )}

      <DataTable
        caption="Danh sách sân thuộc quyền quản lý của chủ sân"
        columns={columns}
        data={filteredItems}
        rowKey={(court) => court.id}
        loading={query.isPending}
        error={query.isError ? query.error : undefined}
        onRetry={() => void query.refetch()}
        responsiveCards
        emptyTitle={activeChips.length > 0 ? 'Không có sân khớp bộ lọc' : 'Bạn chưa có sân nào'}
        emptyDescription={
          activeChips.length > 0
            ? 'Thử xóa bớt bộ lọc để xem lại tất cả sân.'
            : 'Các sân được tạo cho tài khoản này sẽ xuất hiện tại đây.'
        }
      />

      {query.data && (
        <RecordPagination
          pagination={query.data.pagination}
          page={page}
          disabled={query.isPlaceholderData}
          onChange={(nextPage) => setParams(nextPage > 0 ? { page: String(nextPage) } : {})}
          label="Phân trang sân của tôi"
        />
      )}
    </section>
  )
}
