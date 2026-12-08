import { useCallback, useState, type ReactNode } from 'react'
import { PageLoadingContext } from './page-loading-context'
import { LoadingState } from './page-state'

export function PageLoadingProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(0)
  const register = useCallback(() => {
    setPending((count) => count + 1)
    return () => setPending((count) => count - 1)
  }, [])
  const loading = pending > 0

  return (
    <PageLoadingContext value={register}>
      <div
        className="app-content"
        inert={loading}
        aria-hidden={loading || undefined}
        aria-busy={loading || undefined}
      >
        {children}
      </div>
      {loading && (
        <div className="page-loading-overlay">
          <LoadingState fullPage={false} />
        </div>
      )}
    </PageLoadingContext>
  )
}
