import { useContext, useLayoutEffect } from 'react'
import { PageLoadingContext } from '@/shared/components/page-loading-context'
import { useInitialLoading } from './use-initial-loading'

export function usePageLoading(pending: boolean) {
  const register = useContext(PageLoadingContext)
  const initialLoading = useInitialLoading(pending)
  useLayoutEffect(() => {
    if (initialLoading && register) return register()
  }, [initialLoading, register])
  return initialLoading && Boolean(register)
}
