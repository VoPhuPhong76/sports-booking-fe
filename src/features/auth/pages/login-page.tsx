import { useState } from 'react'
import { useNavigationIntent } from '@/shared/hooks/use-navigation-intent'
import { Navigate, useLocation, useNavigate, useNavigation } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '@/shared/auth/use-auth'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/button'
import { FormField } from '@/shared/components/form-field'
import type { User } from '@/shared/auth/types'
import { can, canAdmin } from '@/features/identity/access'
import { SessionRestoreState } from '../components/session-restore-state'
import { login } from '../api'
import { loginSchema, type LoginValues } from '../schemas'

function safeReturnPath(state: unknown): string | undefined {
  if (
    state &&
    typeof state === 'object' &&
    'from' in state &&
    typeof state.from === 'string' &&
    state.from.startsWith('/') &&
    !state.from.startsWith('//') &&
    !state.from.startsWith('/login')
  ) {
    return state.from
  }
  return undefined
}

function landingPath(user: User) {
  if (user.roles.includes('ADMIN')) return '/admin'
  return canAdmin(user) && !can(user, 'USER_READ_SELF') ? '/admin' : '/account'
}

export function Component() {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const navigation = useNavigation()
  const captureNavigation = useNavigationIntent()
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const returnPath = safeReturnPath(location.state)

  async function submit(values: LoginValues) {
    const stillHere = captureNavigation()
    setServerError('')
    try {
      const user = await login(values)
      if (!stillHere()) return
      queryClient.clear()
      navigate(returnPath ?? landingPath(user), { replace: true })
    } catch (error) {
      if (!stillHere()) return
      setServerError(errorMessage(error))
      if (error instanceof ApiError) {
        Object.entries(error.fieldErrors || {}).forEach(([name, message]) => {
          if (name === 'email' || name === 'password') setError(name, { message })
        })
      }
    }
  }

  if (auth.status === 'restoring' || auth.status === 'restore-unavailable')
    return <SessionRestoreState unavailable={auth.status === 'restore-unavailable'} />
  if (auth.user)
    return navigation.state === 'idle' ? (
      <Navigate to={returnPath ?? landingPath(auth.user)} replace />
    ) : null

  return (
    <div className="container auth-page">
      <div className="auth-story">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          Trang chủ
        </Link>
        <p className="eyebrow">HẸN NHAU TRÊN SÂN</p>
        <h1>
          Một trận đấu hay
          <br />
          bắt đầu từ đây.
        </h1>
        <p>Đăng nhập để xem tài khoản và tiếp tục hành trình thể thao của bạn.</p>
        <div className="auth-decoration" aria-hidden="true">
          <div className="court-lines">
            <span />
          </div>
        </div>
      </div>
      <section className="auth-card" aria-labelledby="login-heading">
        <span className="section-icon">
          <ShieldCheck size={23} aria-hidden="true" />
        </span>
        <h2 id="login-heading">Chào mừng trở lại</h2>
        <p className="muted">Đăng nhập bằng tài khoản đã xác minh email.</p>
        {typeof location.state?.notice === 'string' && <p role="status">{location.state.notice}</p>}
        <form onSubmit={handleSubmit(submit)} noValidate>
          <FormField
            icon={Mail}
            id="email"
            label="Email"
            type="email"
            autoComplete="username"
            placeholder="ban@example.com"
            {...register('email')}
            error={errors.email?.message}
          />
          <FormField
            icon={KeyRound}
            id="password"
            label="Mật khẩu"
            type="password"
            autoComplete="current-password"
            {...register('password')}
            error={errors.password?.message}
          />
          {serverError && (
            <p className="auth-alert" role="alert">
              {serverError}
            </p>
          )}
          <Button type="submit" busy={isSubmitting} className="full-width">
            {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </Button>
        </form>
        <nav className="identity-links" aria-label="Hỗ trợ đăng nhập">
          <Link to="/register">Tạo tài khoản mới</Link>
          <Link to="/forgot-password">Quên mật khẩu?</Link>
          <Link to="/resend-verification">Gửi lại email kích hoạt</Link>
        </nav>
      </section>
    </div>
  )
}
