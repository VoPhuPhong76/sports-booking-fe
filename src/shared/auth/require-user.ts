import { ApiError } from '@/shared/api/errors'
import { session } from './session'

// Capture mutation ownership before an async request so completion cannot update another account.
export function requireCurrentUser(expectedUserId: string | undefined): string {
  session.sync()
  const auth = session.getSnapshot()
  if (auth.status !== 'authenticated' || !auth.user) {
    throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Vui lòng đăng nhập để tiếp tục.')
  }
  if (auth.user.id !== expectedUserId) {
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
  }
  return auth.user.id
}

export async function withCurrentUser<T>(
  expectedUserId: string | undefined,
  request: () => Promise<T>,
): Promise<T> {
  const userId = requireCurrentUser(expectedUserId)
  const sessionId = session.getSessionId()
  const result = await request()
  requireCurrentUser(userId)
  if (session.getSessionId() !== sessionId)
    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
  return result
}
