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
      ACCOUNT_DISABLED: 'Tài khoản đã bị vô hiệu hóa.',
      EMAIL_ALREADY_EXISTS: 'Email đã được đăng ký.',
      VERIFICATION_TOKEN_INVALID:
        'Liên kết kích hoạt không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu email mới.',
      INVALID_CURRENT_PASSWORD: 'Mật khẩu hiện tại chưa đúng.',
      OTP_INVALID: 'Mã OTP chưa đúng. Vui lòng kiểm tra và thử lại.',
      OTP_NOT_FOUND: 'Mã OTP không còn hiệu lực. Vui lòng yêu cầu mã mới.',
      OTP_TOO_MANY_ATTEMPTS: 'Bạn đã nhập sai OTP quá nhiều lần. Vui lòng yêu cầu mã mới.',
      PASSWORD_REUSED: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
      TOO_MANY_REQUESTS: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.',
      ACCESS_DENIED: 'Bạn chưa có quyền thực hiện chức năng này.',
      TOKEN_REVOKED: 'Phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.',
      REFRESH_TOKEN_REUSED: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.',
      CANNOT_MODIFY_SELF: 'Không thể thực hiện thay đổi này với tài khoản của chính bạn.',
      OPTIMISTIC_LOCK_CONFLICT:
        'Dữ liệu đã được người khác cập nhật. Vui lòng tải lại trước khi sửa tiếp.',
      ROLE_PERMISSION_CHANGE_NOT_ALLOWED: 'Không thể thay đổi quyền của vai trò này.',
      ADMIN_PERMISSIONS_INSUFFICIENT: 'Vai trò ADMIN phải giữ các quyền quản trị bắt buộc.',
      ROLE_PERMISSION_CHANGE_MISMATCH:
        'Danh sách quyền đã thay đổi. Vui lòng bắt đầu yêu cầu OTP mới.',
      ROLE_PERMISSION_CHANGE_PENDING_NOT_FOUND:
        'Yêu cầu thay đổi quyền đã hết hạn. Vui lòng yêu cầu OTP mới.',
      SPORT_IN_USE: 'Môn này đã có sân sử dụng. Bạn có thể đổi trạng thái sang Ngừng hoạt động.',
      SPORT_CODE_EXISTS: 'Mã môn này đã được sử dụng.',
      SPORT_INACTIVE: 'Môn này đã ngừng hoạt động. Vui lòng chọn môn khác.',
      SPORT_NOT_FOUND: 'Môn thể thao không tồn tại.',
      SPORT_CATALOGUE_NOT_FOUND: 'Không tìm thấy môn thể thao.',
      COURT_NOT_FOUND: 'Không tìm thấy sân.',
      COURT_ACCESS_DENIED: 'Bạn không có quyền thao tác với sân này.',
      COURT_PUBLISH_NOT_ALLOWED: 'Chỉ có thể công bố sân đang ở trạng thái bản nháp.',
      DUPLICATE_OPERATING_DAY: 'Mỗi ngày trong tuần chỉ được cấu hình một lần.',
      INVALID_OPERATING_HOURS:
        'Giờ mở cửa phải trước giờ đóng cửa, dùng phút tròn và chứa ít nhất 1 khung giờ.',
      INVALID_PRICE_RULE_TIME: 'Giờ bắt đầu phải trước giờ kết thúc và phải dùng phút tròn.',
      PRICE_RULE_OVERLAP: 'Các khung giá trong cùng một ngày không được chồng lấn nhau.',
      INVALID_CLOSURE_TIME: 'Giờ bắt đầu đóng cửa phải trước giờ kết thúc và phải dùng phút tròn.',
      COURT_CLOSURE_OVERLAP: 'Khoảng thời gian này bị trùng với một lịch đóng cửa đã có.',
      COURT_CLOSURE_NOT_FOUND: 'Không tìm thấy lịch đóng cửa.',
      USER_NOT_FOUND: 'Không tìm thấy tài khoản.',
      USER_ALREADY_DISABLED: 'Tài khoản đã bị vô hiệu hóa.',
      USER_ALREADY_LOCKED: 'Tài khoản đã bị khóa.',
      USER_NOT_LOCKED: 'Tài khoản hiện không bị khóa.',
    }
    return messages[error.code] || error.message
  }
  return 'Hiện không kết nối được dịch vụ. Bạn vui lòng thử lại.'
}
