import { useState } from 'react'

export function useInitialLoading(pending: boolean) {
  const [ready, setReady] = useState(!pending)
  // Once the first load settles, subsequent requests only update their own section.
  if (!ready && !pending) setReady(true)
  return !ready && pending
}
