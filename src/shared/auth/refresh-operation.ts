import { ApiError } from '@/shared/api/errors'

const KEY = 'sports-booking.refresh-operation'
// Shorter than the server's 120-second recovery window. Never replay an uncertain
// old token after that window, because it may revoke the user's other sessions.
const RECOVERY_WINDOW = 110_000
export async function refreshOperation(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  try {
    const previous = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (previous?.fingerprint === fingerprint) {
      if (
        typeof previous.key !== 'string' ||
        !Number.isFinite(previous.startedAt) ||
        Date.now() - previous.startedAt > RECOVERY_WINDOW ||
        Date.now() < previous.startedAt
      ) {
        throw new ApiError(
          503,
          'AUTH_RECOVERY_EXPIRED',
          'Không thể xác minh lần làm mới phiên trước. Vui lòng đăng nhập lại.',
        )
      }
      return previous.key
    }
    const key = crypto.randomUUID()
    localStorage.setItem(KEY, JSON.stringify({ fingerprint, key, startedAt: Date.now() }))
    return key
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(
      503,
      'AUTH_STORAGE_UNAVAILABLE',
      'Trình duyệt chưa lưu được phiên. Vui lòng kiểm tra quyền lưu trữ hoặc đăng nhập lại.',
    )
  }
}
