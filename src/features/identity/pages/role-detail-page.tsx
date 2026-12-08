import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { SectionLoadingState, ErrorState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { Button } from '@/shared/components/button'
import { identityApi } from '../api'
import { adminRequiredPermissions, can } from '../access'
import { otpSchema, type Role } from '../schemas'
import { IdentityForm } from '../components/identity-form'
import { ConflictNotice } from '../components/conflict-notice'

export function Component() {
  const { code = '' } = useParams()
  const { user } = useAuth()
  const client = useQueryClient()
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState('')
  const key = ['identity', user?.id, 'role', code]
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => identityApi.role(code, signal) })
  usePageLoading(query.isLoading)
  if (query.isPending) return <SectionLoadingState label="Đang tải vai trò…" />
  if (query.isError)
    return (
      <ErrorState
        error={query.error}
        onRetry={() => {
          void query.refetch()
        }}
      />
    )
  return (
    <div className="identity-stack">
      <Link to="/admin/roles">← Danh sách vai trò</Link>
      <h1>Vai trò {query.data.code}</h1>
      <p>
        {query.data.name} · {query.data.description}
      </p>
      {notice && <p role="status">{notice}</p>}
      {conflict && (
        <ConflictNotice
          busy={query.isFetching}
          onReload={() => {
            void query.refetch().then((result) => {
              if (result.isSuccess) setConflict(false)
            })
          }}
        />
      )}
      <RoleEditor
        key={code + ':' + query.data.version}
        role={query.data}
        blocked={conflict}
        onConflict={() => setConflict(true)}
        onSaved={(role) => {
          client.setQueryData(key, role)
          void client.invalidateQueries({ queryKey: ['identity', user?.id, 'roles'] })
          setNotice('Đã cập nhật quyền của vai trò.')
        }}
      />
    </div>
  )
}
function RoleEditor({
  role,
  blocked,
  onConflict,
  onSaved,
}: {
  role: Role
  blocked: boolean
  onConflict: () => void
  onSaved: (role: Role) => void
}) {
  const { user } = useAuth()
  const client = useQueryClient()
  const navigate = useNavigate()
  const workspace = useWorkspace()
  const [selected, setSelected] = useState(role.permissionCodes)
  const [filter, setFilter] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [applying, setApplying] = useState(false)
  const lock = useRef(false)
  const [pending, setPending] = useState<{
    version: number
    codes: string[]
    expiresAt: number
  } | null>(null)
  const [now, setNow] = useState(Date.now)
  const catalog = useQuery({
    queryKey: ['identity', user?.id, 'permissions', ''],
    queryFn: ({ signal }) => identityApi.permissions('', signal),
  })
  usePageLoading(catalog.isLoading)
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [pending])
  const writable = can(user, 'ROLE_MANAGE') && role.code !== 'CUSTOMER' && !blocked
  const seconds = pending ? Math.max(0, Math.ceil((pending.expiresAt - now) / 1000)) : 0
  async function requestOtp() {
    if (!writable || lock.current) return
    if (!selected.length) {
      setFailure('Chọn ít nhất một quyền.')
      return
    }
    if (
      role.code === 'ADMIN' &&
      !adminRequiredPermissions.every((code) => selected.includes(code))
    ) {
      setFailure('Vai trò ADMIN phải giữ các quyền quản trị bắt buộc.')
      return
    }
    lock.current = true
    setBusy(true)
    setFailure('')
    try {
      const codes = [...selected].sort()
      const response = await identityApi.requestPermissionChange(role.code, role.version, codes)
      const time = Date.now()
      setNow(time)
      setPending({
        version: role.version,
        codes,
        expiresAt: time + response.expiresInSeconds * 1000,
      })
    } catch (error) {
      setFailure(errorMessage(error))
      if (error instanceof ApiError && error.code === 'OPTIMISTIC_LOCK_CONFLICT') onConflict()
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  return (
    <section className="content-panel identity-stack">
      <h2>Quyền của vai trò</h2>
      {role.code === 'CUSTOMER' && (
        <p>Quyền của vai trò CUSTOMER được cố định và không thể thay đổi.</p>
      )}
      {role.code === 'ADMIN' && (
        <p>
          Các quyền quản trị bắt buộc được giữ lại. Thay đổi quyền sẽ kết thúc phiên đăng nhập của
          các tài khoản mang vai trò này.
        </p>
      )}
      {!can(user, 'ROLE_MANAGE') && <p>Bạn có quyền xem; chưa có quyền thay đổi vai trò.</p>}
      <div className="form-field">
        <label htmlFor="filter-permissions">Tìm trong danh sách quyền</label>
        <input
          id="filter-permissions"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      {catalog.isPending ? (
        <SectionLoadingState label="Đang tải danh sách quyền…" />
      ) : catalog.isError ? (
        <ErrorState
          error={catalog.error}
          onRetry={() => {
            void catalog.refetch()
          }}
        />
      ) : (
        <fieldset
          className="identity-choices permission-choices"
          disabled={!writable || busy || Boolean(pending)}
        >
          <legend>Danh sách quyền</legend>
          {catalog.data
            .filter((item) =>
              (item.code + ' ' + item.name + ' ' + item.module)
                .toLowerCase()
                .includes(filter.toLowerCase()),
            )
            .map((item) => (
              <label key={item.code}>
                <input
                  type="checkbox"
                  checked={selected.includes(item.code)}
                  disabled={role.code === 'ADMIN' && adminRequiredPermissions.includes(item.code)}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? [...selected, item.code]
                        : selected.filter((value) => value !== item.code),
                    )
                  }
                />
                <span>
                  {item.name}
                  <small>
                    {item.code} · {item.module}
                  </small>
                </span>
              </label>
            ))}
        </fieldset>
      )}
      <p>{selected.length} quyền được chọn.</p>
      {!pending && can(user, 'ROLE_MANAGE') && role.code !== 'CUSTOMER' && (
        <Button
          disabled={!writable || catalog.isPending || catalog.isError}
          busy={busy}
          onClick={() => {
            void requestOtp()
          }}
        >
          Yêu cầu OTP thay đổi quyền
        </Button>
      )}
      {pending && (
        <div className="identity-stack">
          <p role="status">
            Yêu cầu OTP đã được tiếp nhận. Hãy kiểm tra email của tài khoản quản trị và dùng mã mới
            nhất. Còn {seconds} giây.
          </p>
          {seconds > 0 && (
            <IdentityForm
              name="role-otp"
              schema={z.object({ otp: otpSchema })}
              fields={[
                {
                  name: 'otp',
                  label: 'OTP xác nhận quyền',
                  inputMode: 'numeric',
                  maxLength: 6,
                  autoComplete: 'one-time-code',
                },
              ]}
              disabled={blocked || applying}
              submitLabel="Xác nhận cập nhật quyền"
              onSubmit={async (v) => {
                const sessionId = session.getSessionId()
                setApplying(true)
                try {
                  if (Date.now() >= pending.expiresAt)
                    throw new ApiError(
                      400,
                      'OTP_NOT_FOUND',
                      'OTP đã hết hạn. Vui lòng yêu cầu lại.',
                    )
                  const saved = await identityApi.applyPermissions(
                    role.code,
                    pending.version,
                    pending.codes,
                    v.otp,
                  )
                  session.sync()
                  if (session.getSessionId() !== sessionId) {
                    throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
                  }
                  if (user?.roles.includes(role.code)) {
                    session.clear()
                    client.clear()
                    navigate(workspace.login, {
                      replace: true,
                      state: {
                        notice: 'Đã cập nhật quyền. Vui lòng đăng nhập lại để nhận quyền mới.',
                      },
                    })
                  } else {
                    setPending(null)
                    onSaved(saved)
                  }
                } catch (error) {
                  setFailure(errorMessage(error))
                  if (
                    error instanceof ApiError &&
                    [
                      'OPTIMISTIC_LOCK_CONFLICT',
                      'OTP_NOT_FOUND',
                      'OTP_TOO_MANY_ATTEMPTS',
                      'ROLE_PERMISSION_CHANGE_PENDING_NOT_FOUND',
                      'ROLE_PERMISSION_CHANGE_MISMATCH',
                    ].includes(error.code)
                  ) {
                    setPending(null)
                    if (error.code === 'OPTIMISTIC_LOCK_CONFLICT') onConflict()
                  }
                  throw error
                } finally {
                  setApplying(false)
                }
              }}
            />
          )}
          {seconds === 0 && <p role="alert">OTP đã hết hạn. Bắt đầu lại để nhận mã mới.</p>}
          <Button
            variant="secondary"
            disabled={applying}
            onClick={() => {
              setPending(null)
              setFailure('')
            }}
          >
            Hủy yêu cầu và chọn lại quyền
          </Button>
        </div>
      )}
      {failure && (
        <p role="alert" className="auth-alert">
          {failure}
        </p>
      )}
    </section>
  )
}
