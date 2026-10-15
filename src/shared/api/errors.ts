export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors?: Record<string, string>

  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const messages: Record<string, string> = {
      INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng.',
      ACCOUNT_NOT_VERIFIED: 'Bạn cần xác minh email trước khi đăng nhập.',
      AUTHENTICATION_REQUIRED: 'Vui lòng đăng nhập để tiếp tục.',
      TOKEN_INVALID: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      ACCOUNT_LOCKED: 'Tài khoản đang bị khóa.',
    }
    return messages[error.code] || error.message
  }
  return 'Hiện không kết nối được dịch vụ. Bạn vui lòng thử lại.'
}
