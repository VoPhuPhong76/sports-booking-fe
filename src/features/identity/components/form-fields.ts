export interface IdentityField {
  name: string
  label: string
  type?: string
  autoComplete?: string
  defaultValue?: string
  inputMode?: 'numeric'
  maxLength?: number
}
export const passwordFields: IdentityField[] = [
  {
    name: 'otp',
    label: 'Mã OTP',
    autoComplete: 'one-time-code',
    inputMode: 'numeric',
    maxLength: 6,
  },
  { name: 'newPassword', label: 'Mật khẩu mới', type: 'password', autoComplete: 'new-password' },
  {
    name: 'confirmPassword',
    label: 'Xác nhận mật khẩu mới',
    type: 'password',
    autoComplete: 'new-password',
  },
]
export const profileFields = (fullName = '', phone = ''): IdentityField[] => [
  { name: 'fullName', label: 'Họ và tên', autoComplete: 'name', defaultValue: fullName },
  { name: 'phone', label: 'Số điện thoại', type: 'tel', autoComplete: 'tel', defaultValue: phone },
]
