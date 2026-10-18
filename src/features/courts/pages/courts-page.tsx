import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Search, SlidersHorizontal } from 'lucide-react'
import { useCourts, useSports } from '../queries'
import { CourtCard } from '../components/court-card'
import { Button } from '@/shared/components/button'
import { EmptyState, ErrorState, LoadingState } from '@/shared/components/page-state'
import { readPage } from '@/shared/utils/format'

export function Component() {
  const [params, setParams] = useSearchParams()
  const page = readPage(params.get('page'))
  const sports = useSports()
  const courts = useCourts({
    keyword: params.get('keyword') || undefined,
    city: params.get('city') || undefined,
    sportId: params.get('sportId') || undefined,
    page,
    size: 9,
  })

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const keyword = String(form.get('keyword') || '').trim()
    const city = String(form.get('city') || '').trim()
    const sportId = String(form.get('sportId') || '')
    const next = new URLSearchParams()
    if (keyword.trim()) next.set('keyword', keyword.trim())
    if (city.trim()) next.set('city', city.trim())
    if (sportId) next.set('sportId', sportId)
    setParams(next)
  }
  function changePage(nextPage: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(nextPage))
    setParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return (
    <div className="container page-container">
      <div className="page-heading">
        <p className="eyebrow">KHÁM PHÁ SÂN</p>
        <h1>Tìm nơi cho trận đấu tiếp theo.</h1>
        <p className="muted">Chọn môn yêu thích và khu vực thuận tiện cho bạn.</p>
      </div>
      <form key={params.toString()} className="filter-bar" onSubmit={search} role="search">
        <div className="filter-keyword">
          <Search size={19} aria-hidden="true" />
          <label className="sr-only" htmlFor="court-keyword">
            Tên sân hoặc từ khóa
          </label>
          <input
            id="court-keyword"
            name="keyword"
            defaultValue={params.get('keyword') || ''}
            placeholder="Tên sân hoặc từ khóa"
          />
        </div>
        <div className="filter-control">
          <label htmlFor="court-city">Thành phố</label>
          <input
            id="court-city"
            name="city"
            defaultValue={params.get('city') || ''}
            placeholder="Tất cả khu vực"
          />
        </div>
        <div className="filter-control">
          <label htmlFor="court-sport">Môn thể thao</label>
          <select id="court-sport" name="sportId" defaultValue={params.get('sportId') || ''}>
            <option value="">Tất cả môn</option>
            {sports.data?.map((sport) => (
              <option key={sport.id} value={sport.id}>
                {sport.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit">
          <SlidersHorizontal size={16} aria-hidden="true" />
          Tìm sân
        </Button>
      </form>
      {sports.isError && (
        <p className="inline-note">
          Chưa tải được bộ lọc môn thể thao. Bạn vẫn có thể tìm theo tên và thành phố.
        </p>
      )}
      {courts.isPending && <LoadingState label="Đang tìm sân phù hợp…" />}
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
              {courts.data.items.map((court) => (
                <CourtCard key={court.id} court={court} />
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
                disabled={!courts.data.pagination.hasPrevious}
                onClick={() => changePage(page - 1)}
              >
                Trang trước
              </Button>
              <span>
                Trang {page + 1} / {courts.data.pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={!courts.data.pagination.hasNext}
                onClick={() => changePage(page + 1)}
              >
                Trang sau
              </Button>
            </nav>
          )}
          {courts.data.pagination.totalElements > 0 && courts.data.items.length === 0 && (
            <Button variant="secondary" onClick={() => changePage(0)}>
              Về trang đầu
            </Button>
          )}
        </>
      )}
    </div>
  )
}
