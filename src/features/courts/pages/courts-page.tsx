import type { FormEvent } from 'react'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { CourtRecommendations } from '@/features/recommendations/court-recommendations'
import { useFilterDraft, useFilterParams } from '@/shared/hooks/use-filter-params'
import { Search } from 'lucide-react'
import { useCourts, useSports } from '../queries'
import { CourtCard } from '../components/court-card'
import { CityPicker } from '../components/city-picker'
import { courtSearchParams, searchFields } from '../search-filters'
import { SportPicker } from '@/features/courts/components/sport-picker'
import { FinderField } from '@/shared/components/finder-field'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState } from '@/shared/components/page-state'
import { ResultsRegion } from '@/shared/components/results-region'
import { readPage } from '@/shared/utils/format'

export function Component() {
  const [params, setParams] = useFilterParams()
  const sportCode = params.get('sportCode')?.trim().toUpperCase() || ''
  const sportId = sportCode ? '' : params.get('sportId') || ''
  const sports = useSports()
  const selectedSport = sports.data?.find((sport) =>
    sportCode ? sport.code === sportCode : sport.id === sportId,
  )
  const draft = useFilterDraft({
    keyword: params.get('keyword') || '',
    city: params.get('city') || '',
    sportCode: sportCode || selectedSport?.code || sportId,
  })
  const page = readPage(params.get('page'))
  usePageLoading(sports.isLoading)
  const filterValues = {
    keyword: params.get('keyword'),
    city: params.get('city'),
    sportCode: selectedSport?.name ?? (sportCode || (sportId ? 'Môn đã chọn' : null)),
  }
  const courts = useCourts({
    keyword: params.get('keyword') || undefined,
    city: params.get('city') || undefined,
    sportId: sportId || undefined,
    sportCode: sportCode || undefined,
    page,
    size: 9,
  })

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = courtSearchParams(event.currentTarget)
    if (sportId && next.get('sportCode') === sportId) {
      next.delete('sportCode')
      next.set('sportId', sportId)
    }
    setParams(next)
  }

  function removeFilter(field: (typeof searchFields)[number]) {
    const next = new URLSearchParams(params)
    next.delete(field)
    if (field === 'sportCode') next.delete('sportId')
    next.delete('page')
    setParams(next)
  }
  function changePage(nextPage: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(nextPage))
    setParams(next)
  }
  return (
    <div className="container page-container">
      <div className="page-heading catalogue-heading">
        <p className="eyebrow">KHÁM PHÁ SÂN</p>
        <h1>Tìm nơi cho trận đấu tiếp theo.</h1>
        <p className="muted">Chọn môn yêu thích và khu vực thuận tiện cho bạn.</p>
      </div>
      <form className="filter-bar" onSubmit={search} role="search">
        <FinderField id="court-keyword" label="Tên sân hoặc từ khóa" icon={Search}>
          <input
            id="court-keyword"
            name="keyword"
            {...draft.field('keyword')}
            placeholder="Nhập từ khóa"
          />
        </FinderField>
        <CityPicker id="court-city" {...draft.field('city')} />
        <SportPicker
          id="court-sport"
          sports={sports.data}
          {...draft.field('sportCode')}
          allLabel="Tất cả môn"
        />
        <Button type="submit">
          <Search size={17} aria-hidden="true" />
          Tìm sân
        </Button>
      </form>
      {sports.isError && (
        <p className="inline-note">
          Chưa tải được bộ lọc môn thể thao. Bạn vẫn có thể tìm theo tên và thành phố.
        </p>
      )}
      {searchFields.some((field) => filterValues[field]) && (
        <div className="court-active-filters" aria-label="Bộ lọc đang áp dụng" role="group">
          {searchFields.map(
            (field) =>
              filterValues[field] && (
                <Button key={field} variant="secondary" onClick={() => removeFilter(field)}>
                  Bỏ lọc {filterValues[field]}
                </Button>
              ),
          )}
        </div>
      )}
      <CourtRecommendations
        keyword={params.get('keyword')?.trim() || ''}
        city={params.get('city') || ''}
        sportId={sportId}
        sportCode={sportCode}
      />
      <ResultsRegion
        fullPage
        label="Kết quả tìm sân"
        layout="courts"
        pending={courts.isPending}
        updating={courts.isFetching && !courts.isPending}
        previous={courts.isPlaceholderData}
        loadingLabel="Đang tìm sân phù hợp…"
      >
        {courts.isError && (
          <ErrorState
            error={courts.error}
            onRetry={() => {
              void courts.refetch()
            }}
          />
        )}
        {courts.data && (
          <>
            <div className="result-heading">
              <p>
                <strong>{courts.data.pagination.totalElements}</strong> sân phù hợp
              </p>
              <span>Sắp xếp theo tên sân</span>
            </div>
            {courts.data.items.length ? (
              <div className="court-grid">
                {courts.data.items.map((court, index) => (
                  <CourtCard key={court.id} court={court} priority={index === 0} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="Chưa tìm thấy sân phù hợp"
                description="Thử đổi từ khóa, môn thể thao hoặc khu vực tìm kiếm."
              />
            )}
            {courts.data.pagination.totalPages > 1 && (
              <nav aria-label="Phân trang danh sách sân" className="pagination">
                <Button
                  variant="secondary"
                  disabled={courts.isPlaceholderData || !courts.data.pagination.hasPrevious}
                  onClick={() => changePage(page - 1)}
                >
                  Trang trước
                </Button>
                <span>
                  Trang {courts.data.pagination.page + 1} / {courts.data.pagination.totalPages}
                </span>
                <Button
                  variant="secondary"
                  disabled={courts.isPlaceholderData || !courts.data.pagination.hasNext}
                  onClick={() => changePage(page + 1)}
                >
                  Trang sau
                </Button>
              </nav>
            )}
            {courts.data.pagination.totalElements > 0 && courts.data.items.length === 0 && (
              <Button
                variant="secondary"
                disabled={courts.isPlaceholderData}
                onClick={() => changePage(0)}
              >
                Về trang đầu
              </Button>
            )}
          </>
        )}
      </ResultsRegion>
    </div>
  )
}
