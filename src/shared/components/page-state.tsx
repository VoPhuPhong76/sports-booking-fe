import { AlertCircle, LoaderCircle, RotateCw, SearchX } from 'lucide-react'
import { errorMessage } from '@/shared/api/errors'
import { Button } from './button'

export function LoadingState({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="page-state" role="status">
      <span className="state-symbol">
        <LoaderCircle className="spin" size={23} aria-hidden="true" />
      </span>
      <p>{label}</p>
    </div>
  )
}

export function ErrorState({
  error,
  title = 'Chưa tải được dữ liệu',
  onRetry,
}: {
  error: unknown
  title?: string
  onRetry?: () => void
}) {
  return (
    <div className="page-state" role="alert">
      <span className="state-symbol">
        <AlertCircle size={24} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          <RotateCw size={15} aria-hidden="true" /> Thử lại
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="page-state">
      <span className="state-symbol">
        <SearchX size={24} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  )
}
