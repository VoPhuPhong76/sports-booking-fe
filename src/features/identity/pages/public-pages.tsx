import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { AuthPanel } from '../components/auth-panel'
import { IdentityForm } from '../components/identity-form'
import { passwordFields, profileFields } from '../components/form-fields'
import { emailFormSchema, registerSchema, resetPasswordSchema } from '../schemas'
import {
  forgotPassword,
  registerAccount,
  resendVerification,
  resetPassword,
  verifyEmail,
} from '../api'
import { errorMessage } from '@/shared/api/errors'
import { SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { useCooldown } from '../hooks/use-cooldown'

const emailField = { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }
export function RegisterPage() {
  const [done, setDone] = useState(false)
  return (
    <AuthPanel title="Đăng ký tài khoản">
      {done ? (
        <div role="status">
          <p>
            Đăng ký thành công. Vui lòng kiểm tra hộp thư và mở liên kết kích hoạt trước khi đăng
            nhập.
          </p>
          <Link to="/resend-verification">Chưa nhận được email?</Link>
        </div>
      ) : (
        <>
          <p>Tạo tài khoản khách hàng để bắt đầu. Mật khẩu cần 8–36 ký tự, gồm chữ và số.</p>
          <IdentityForm
            name="register"
            schema={registerSchema}
            fields={[
              emailField,
              ...profileFields(),
              {
                name: 'password',
                label: 'Mật khẩu',
                type: 'password',
                autoComplete: 'new-password',
              },
              {
                name: 'confirmPassword',
                label: 'Xác nhận mật khẩu',
                type: 'password',
                autoComplete: 'new-password',
              },
            ]}
            submitLabel="Tạo tài khoản"
            onSubmit={async (v) => {
              await registerAccount({
                email: v.email,
                fullName: v.fullName,
                phone: v.phone,
                password: v.password,
              })
              setDone(true)
            }}
          />
        </>
      )}
    </AuthPanel>
  )
}
export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [status, setStatus] = useState<{ token: string; done: boolean; error: string } | null>(null)
  const request = useRef<{ token: string; promise: Promise<void> } | null>(null)
  useEffect(() => {
    if (!token) return
    let active = true
    if (request.current?.token !== token) request.current = { token, promise: verifyEmail(token) }
    void request.current.promise
      .then(() => {
        if (active) setStatus({ token, done: true, error: '' })
      })
      .catch((error: unknown) => {
        if (active) setStatus({ token, done: false, error: errorMessage(error) })
      })
    return () => {
      active = false
    }
  }, [token])
  const current = status?.token === token ? status : null
  usePageLoading(Boolean(token && !current))
  return (
    <AuthPanel title="Kích hoạt tài khoản">
      {!token ? (
        <p role="alert">
          Liên kết thiếu mã kích hoạt. Hãy mở liên kết trong email hoặc yêu cầu gửi lại.
        </p>
      ) : !current ? (
        <SectionLoadingState label="Đang xác minh email…" />
      ) : current.done ? (
        <p role="status">Email đã được xác minh. Bạn có thể đăng nhập.</p>
      ) : (
        <p role="alert" className="auth-alert">
          {current.error}
        </p>
      )}
      <Link to="/resend-verification">Gửi lại email kích hoạt</Link>
    </AuthPanel>
  )
}
export function ResendVerificationPage() {
  const cooldown = useCooldown()
  const [done, setDone] = useState(false)
  return (
    <AuthPanel title="Gửi lại email kích hoạt">
      <p>
        Nhập email đăng ký. Nếu tài khoản đang chờ xác minh, hệ thống sẽ gửi liên kết kích hoạt.
      </p>
      <IdentityForm
        name="resend"
        schema={emailFormSchema}
        fields={[emailField]}
        submitLabel={
          cooldown.remaining ? `Vui lòng đợi ${cooldown.remaining} giây` : 'Gửi lại email'
        }
        disabled={cooldown.remaining > 0}
        onSubmit={async (v) => {
          await resendVerification(v.email)
          setDone(true)
          cooldown.start()
        }}
      />
      {done && (
        <p role="status">
          Nếu email đủ điều kiện, liên kết kích hoạt sẽ được gửi. Bạn vui lòng kiểm tra cả thư rác.
        </p>
      )}
    </AuthPanel>
  )
}
export function ForgotPasswordPage() {
  const workspace = useWorkspace()
  const navigate = useNavigate()
  return (
    <AuthPanel title="Quên mật khẩu">
      <p>
        Nhập email tài khoản. Nếu tài khoản đang hoạt động, bạn sẽ nhận mã OTP để đặt lại mật khẩu.
      </p>
      <IdentityForm
        name="forgot"
        schema={emailFormSchema}
        fields={[emailField]}
        submitLabel="Gửi mã OTP"
        onSubmit={async (v) => {
          await forgotPassword(v.email)
          navigate(workspace.resetPassword, { state: { email: v.email, requested: true } })
        }}
      />
      <Link to={workspace.resetPassword}>Tôi đã có mã OTP</Link>
    </AuthPanel>
  )
}
export function ResetPasswordPage() {
  const workspace = useWorkspace()
  const location = useLocation()
  const [done, setDone] = useState(false)
  const initial = typeof location.state?.email === 'string' ? location.state.email : ''
  return (
    <AuthPanel title="Đặt lại mật khẩu">
      {done ? (
        <p role="status">
          Mật khẩu đã được đặt lại. Các phiên đăng nhập của tài khoản đã kết thúc. Vui lòng đăng
          nhập bằng mật khẩu mới.
        </p>
      ) : (
        <>
          <p>
            Nếu email đủ điều kiện, mã OTP đã được gửi. Nhập mã 6 chữ số và mật khẩu mới gồm 8–36 ký
            tự, có chữ và số.
          </p>
          <IdentityForm
            name="reset"
            schema={resetPasswordSchema}
            fields={[{ ...emailField, defaultValue: initial }, ...passwordFields]}
            submitLabel="Đặt mật khẩu mới"
            onSubmit={async (v) => {
              await resetPassword({ email: v.email, otp: v.otp, newPassword: v.newPassword })
              setDone(true)
            }}
          />
          <Link to={workspace.forgotPassword}>Yêu cầu mã OTP mới</Link>
        </>
      )}
    </AuthPanel>
  )
}
