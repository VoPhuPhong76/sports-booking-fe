import { AlertCircle, RotateCw, SearchX } from 'lucide-react'
import { errorMessage } from '@/shared/api/errors'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { Button } from './button'
import { SkeletonGroup } from './composite/skeleton'

export function LoadingState({
  label = 'Đang tải…',
  fullPage = true,
}: {
  label?: string
  fullPage?: boolean
}) {
  const handled = usePageLoading(fullPage)
  if (handled) return null

  return (
    <div className="page-state loading-state" role="status">
      <span className="loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <p>{label}</p>
    </div>
  )
}

export function FullPageLoadingState() {
  return <LoadingState fullPage />
}

export function SectionLoadingState({ label = 'Đang tải nội dung…' }: { label?: string }) {
  return <SkeletonGroup label={label} />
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
