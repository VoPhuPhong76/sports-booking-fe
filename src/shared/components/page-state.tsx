import { AlertCircle, LoaderCircle, SearchX } from 'lucide-react'
import { errorMessage } from '@/shared/api/errors'
import { Button } from './button'

export function LoadingState({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="page-state" role="status">
      <LoaderCircle className="spin" size={24} aria-hidden="true" />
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
      <AlertCircle size={28} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="page-state">
      <SearchX size={30} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  )
}
