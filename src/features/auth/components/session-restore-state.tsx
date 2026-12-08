import { Button } from '@/shared/components/button'
import { session } from '@/shared/auth/session'
import { useAuth } from '@/shared/auth/use-auth'
import { restoreSession } from '@/shared/api/client'
import { ErrorState, LoadingState } from '@/shared/components/page-state'

export function SessionRestoreState({ unavailable }: { unavailable: boolean }) {
  const auth = useAuth()
  if (unavailable)
    return (
      <div className="container page-container">
        <ErrorState
          title="Chưa thể khôi phục phiên đăng nhập"
          error={auth.restoreError}
          onRetry={() => void restoreSession()}
        />
        <Button variant="secondary" onClick={() => session.clear()}>
          Đăng nhập lại
        </Button>
      </div>
    )
  return <LoadingState fullPage label="Đang khôi phục phiên đăng nhập…" />
}
