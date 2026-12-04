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
import { isAdminPath, loginDestination } from '@/shared/auth/workspace'
import { SessionRestoreState } from '../components/session-restore-state'
import { login } from '../api'
import { loginSchema, type LoginValues } from '../schemas'
import { NavigationEffects } from '@/shared/components/navigation-effects'
import { BrandLogo } from '@/shared/components/brand-logo'
import { env } from '@/shared/config/env'
import './admin-login.css'

function safeReturnPath(state: unknown): string | undefined {
  if (
    state &&
    typeof state === 'object' &&
    'from' in state &&
    typeof state.from === 'string' &&
    state.from.startsWith('/') &&
    !state.from.startsWith('//') &&
    !state.from.startsWith('/login') &&
    !state.from.startsWith('/admin/login')
  ) {
    return state.from
  }
  return undefined
}

export function Component() {
  const auth = useAuth()
  const location = useLocation()
  const adminLogin = isAdminPath(location.pathname)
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
      navigate(loginDestination(user, returnPath), { replace: true })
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
      <Navigate to={loginDestination(auth.user, returnPath)} replace />
    ) : null

  return (
    <div
      className={adminLogin ? 'admin-sign-in' : undefined}
      role={adminLogin ? 'main' : undefined}
      id={adminLogin ? 'main-content' : undefined}
      tabIndex={adminLogin ? -1 : undefined}
    >
      <div className="container auth-page">
        <div className="auth-story">
          {adminLogin ? (
            <Link
              to="/admin"
              className="admin-login-brand"
              aria-label={env.appName + ' — Quản trị'}
            >
              <BrandLogo inverse />
              <span>Quản trị</span>
            </Link>
          ) : (
            <Link to="/" className="back-link">
              <ArrowLeft size={16} aria-hidden="true" /> Trang chủ
            </Link>
          )}
          <p className="eyebrow">{adminLogin ? 'KHU VỰC QUẢN TRỊ' : 'HẸN NHAU TRÊN SÂN'}</p>
          <h1>
            {adminLogin ? 'Vận hành hệ thống.' : 'Một trận đấu hay'}
            <br />
            {adminLogin ? 'Quản lý tập trung.' : 'bắt đầu từ đây.'}
          </h1>
          <p>
            {adminLogin
              ? 'Truy cập dashboard để quản lý tài khoản, lịch đặt sân và thanh toán theo quyền được cấp.'
              : 'Đăng nhập để xem tài khoản và tiếp tục hành trình thể thao của bạn.'}
          </p>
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
          <h2 id="login-heading">{adminLogin ? 'Đăng nhập quản trị' : 'Chào mừng trở lại'}</h2>
          <p className="muted">Đăng nhập bằng tài khoản đã xác minh email.</p>
          {typeof location.state?.notice === 'string' && (
            <p role="status">{location.state.notice}</p>
          )}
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
          {adminLogin && (
            <nav className="identity-links" aria-label="Hỗ trợ đăng nhập quản trị">
              <Link to="/admin/forgot-password">Quên mật khẩu?</Link>
            </nav>
          )}
          {!adminLogin && (
            <nav className="identity-links" aria-label="Hỗ trợ đăng nhập">
              <Link to="/register">Tạo tài khoản mới</Link>
              <Link to="/forgot-password">Quên mật khẩu?</Link>
              <Link to="/resend-verification">Gửi lại email kích hoạt</Link>
            </nav>
          )}
        </section>
      </div>
      {adminLogin && <NavigationEffects />}
    </div>
  )
}
