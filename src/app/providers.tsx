import { useEffect, useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { restoreSession } from '@/shared/api/client'
import { createQueryClient } from './query-client'
import { session } from '@/shared/auth/session'
import { ToastViewport } from '@/shared/components/composite/toast'
import { PageLoadingProvider } from '@/shared/components/page-loading-provider'
import { ChatWidget } from '@/features/ai/chat-widget'

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  useEffect(() => {
    let userId = session.getSnapshot().user?.id
    const unsubscribe = session.subscribe(() => {
      const nextId = session.getSnapshot().user?.id
      if (userId !== nextId) {
        void queryClient.cancelQueries()
        queryClient.clear()
        userId = nextId
      }
      if (session.getSnapshot().status === 'restoring') void restoreSession()
    })
    void restoreSession()
    return unsubscribe
  }, [queryClient])
  return (
    <QueryClientProvider client={queryClient}>
      <PageLoadingProvider>{children}</PageLoadingProvider>
      <ChatWidget />
      <ToastViewport />
    </QueryClientProvider>
  )
}
