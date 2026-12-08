import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import '@/styles/results.css'

type ResultLayout = 'courts' | 'records' | 'table' | 'slots'

function ResultsSkeleton({ layout }: { layout: ResultLayout }) {
  const count = layout === 'records' ? 3 : 6
  const grid = layout === 'courts' ? ' court-grid' : layout === 'slots' ? ' booking-slot-grid' : ''
  return (
    <div className={`results-skeleton skeleton-${layout}${grid}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-item" key={index}>
          {layout === 'courts' && <div className="skeleton-image skeleton-fill" />}
          <div className="skeleton-copy">
            <span className="skeleton-line skeleton-fill" />
            <span className="skeleton-line skeleton-short skeleton-fill" />
            {layout !== 'slots' && <span className="skeleton-line skeleton-fill" />}
          </div>
        </div>
      ))}
    </div>
  )
}

export function ResultsRegion({
  children,
  label,
  pending,
  updating,
  previous = false,
  layout = 'records',
  loadingLabel = 'Đang tải…',
  fullPage = false,
}: {
  children: ReactNode
  label: string
  pending: boolean
  updating: boolean
  previous?: boolean
  layout?: ResultLayout
  loadingLabel?: string
  fullPage?: boolean
}) {
  usePageLoading(fullPage && pending)
  const content = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  // Remember the actual result height before a loading state replaces it.
  useLayoutEffect(() => {
    if (pending || updating || !content.current) return
    const element = content.current
    const measure = () => {
      setHeight(element.getBoundingClientRect().height)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [pending, updating])

  return (
    <section className="results-region" aria-label={label} data-updating={updating || undefined}>
      <div className="results-feedback" role="status" aria-live="polite" aria-atomic="true">
        {(pending || updating) && (
          <>
            <LoaderCircle className="spin" size={15} aria-hidden="true" />
            <span>
              {pending
                ? loadingLabel
                : previous
                  ? 'Đang cập nhật… Đang hiển thị kết quả trước đó.'
                  : 'Đang cập nhật…'}
            </span>
          </>
        )}
      </div>
      <div
        aria-busy={pending || updating}
        style={{ minHeight: pending || updating ? height : undefined }}
      >
        <div ref={content} className="results-content">
          {pending ? <ResultsSkeleton layout={layout} /> : children}
        </div>
      </div>
    </section>
  )
}
