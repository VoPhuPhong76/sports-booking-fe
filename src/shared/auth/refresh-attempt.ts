import { ApiError } from '@/shared/api/errors'

// A durable marker prevents replay after a lost response or a closed tab.
// The backend rotates each refresh token once and has no recovery endpoint.
export async function beginRefreshAttempt(token: string): Promise<() => void> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  const key = 'sports-booking.refresh-attempt.' + fingerprint
  try {
    // An earlier frontend version may already have sent this token.
    const legacy = JSON.parse(localStorage.getItem('sports-booking.refresh-operation') || 'null')
    if (localStorage.getItem(key) !== null || legacy?.fingerprint === fingerprint) {
      throw new ApiError(
        401,
        'AUTH_REFRESH_UNCERTAIN',
        'Không thể xác minh lần làm mới phiên trước. Vui lòng đăng nhập lại.',
      )
    }
    localStorage.setItem(key, 'pending')
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(
      503,
      'AUTH_STORAGE_UNAVAILABLE',
      'Trình duyệt chưa lưu được phiên. Vui lòng kiểm tra quyền lưu trữ hoặc đăng nhập lại.',
    )
  }
  // Only remove after the replacement tokens have been persisted successfully.
  return () => {
    try {
      localStorage.removeItem(key)
    } catch {
      /* Keeping the consumed-token marker is safe. */
    }
  }
}
