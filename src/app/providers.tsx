import { useEffect, useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { restoreSession } from '@/shared/api/client'
import { createQueryClient } from './query-client'

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  useEffect(() => {
    void restoreSession()
  }, [])
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
