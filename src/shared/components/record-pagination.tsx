import type { Pagination } from '@/shared/api/types'
import { Button } from './button'

export function RecordPagination({
  pagination,
  page,
  onChange,
  label,
  disabled = false,
}: {
  pagination: Pagination
  page: number
  onChange: (page: number) => void
  label: string
  disabled?: boolean
}) {
  if (pagination.totalPages <= 1 && page === 0) return null
  return (
    <nav className="pagination" aria-label={label}>
      <Button
        variant="secondary"
        disabled={disabled || !pagination.hasPrevious}
        onClick={() => onChange(Math.max(0, page - 1))}
      >
        Trang trước
      </Button>
      <span>
        Trang {page + 1}
        {pagination.totalPages ? ` / ${pagination.totalPages}` : ''}
      </span>
      <Button
        variant="secondary"
        disabled={disabled || !pagination.hasNext}
        onClick={() => onChange(page + 1)}
      >
        Trang sau
      </Button>
    </nav>
  )
}
