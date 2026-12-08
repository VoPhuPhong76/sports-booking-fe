import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { ApiError, errorMessage } from '@/shared/api/errors'
import { SectionLoadingState, ErrorState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { Button } from '@/shared/components/button'
import { identityApi } from '../api'
import { can, userStatusLabels } from '../access'
import { profileSchema, type EditableUser } from '../schemas'
import { IdentityForm } from '../components/identity-form'
import { profileFields } from '../components/form-fields'
import { RoleSelection } from '../components/role-selection'
import { Confirmation } from '../components/confirmation'
import { ConflictNotice } from '../components/conflict-notice'

export function Component() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const client = useQueryClient()
  const location = useLocation()
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState(
    typeof location.state?.notice === 'string' ? location.state.notice : '',
  )
  const key = ['identity', user?.id, 'user', id]
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => identityApi.user(id, signal) })
  usePageLoading(query.isLoading)
  async function save(operation: () => Promise<EditableUser>) {
    if (conflict) throw new Error('Reload required')
    setNotice('')
    const sessionId = session.getSessionId()
    try {
      const saved = await operation()
      client.setQueryData(key, saved)
      session.updateUser(saved, sessionId)
      await client.invalidateQueries({ queryKey: ['identity', user?.id, 'users'] })
      setNotice('Đã lưu thay đổi tài khoản.')
    } catch (error) {
      if (error instanceof ApiError && error.code === 'OPTIMISTIC_LOCK_CONFLICT') setConflict(true)
      throw error
    }
  }
  if (query.isPending) return <SectionLoadingState label="Đang tải người dùng…" />
  if (query.isError)
    return (
      <ErrorState
        error={query.error}
        onRetry={() => {
          void query.refetch()
        }}
      />
    )
  const target = query.data
  return (
    <div className="identity-stack">
      <Link to="/admin/users">← Danh sách người dùng</Link>
      <h1>Chi tiết người dùng</h1>
      <section className="content-panel">
        <h2>{target.fullName}</h2>
        <dl className="info-list">
          <div>
            <dt>Email</dt>
            <dd>{target.email}</dd>
          </div>
          <div>
            <dt>Điện thoại</dt>
            <dd>{target.phone || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>{userStatusLabels[target.status]}</dd>
          </div>
          <div>
            <dt>Vai trò</dt>
            <dd>{target.roles.join(', ')}</dd>
          </div>
        </dl>
      </section>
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
      <UserEditor key={id + ':' + target.version} target={target} blocked={conflict} save={save} />
    </div>
  )
}
function UserEditor({
  target,
  blocked,
  save,
}: {
  target: EditableUser
  blocked: boolean
  save: (operation: () => Promise<EditableUser>) => Promise<void>
}) {
  const { user } = useAuth()
  const self = user?.id === target.id
  const [selected, setSelected] = useState(target.roles)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [confirm, setConfirm] = useState<'roles' | 'lock' | 'unlock' | 'disable' | null>(null)
  const roleQuery = useQuery({
    queryKey: ['identity', user?.id, 'roles'],
    queryFn: ({ signal }) => identityApi.roles(signal),
    enabled: can(user, 'USER_MANAGE_ROLE') && can(user, 'ROLE_READ'),
  })
  usePageLoading(roleQuery.isLoading)
  const labels = {
    roles: 'Thay đổi vai trò',
    lock: 'Khóa tài khoản',
    unlock: 'Mở khóa tài khoản',
    disable: 'Vô hiệu hóa tài khoản',
  }
  async function confirmAction() {
    if (!confirm || busy || blocked) return
    setBusy(true)
    setFailure('')
    try {
      await save(() =>
        confirm === 'roles'
          ? identityApi.replaceRoles(target.id, target.version, selected)
          : identityApi.userAction(target.id, confirm, target.version),
      )
    } catch (error) {
      setFailure(errorMessage(error))
      throw error
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {can(user, 'USER_UPDATE') && (
        <section className="content-panel identity-stack">
          <h2>Chỉnh sửa thông tin</h2>
          <IdentityForm
            name="admin-profile"
            schema={profileSchema}
            fields={profileFields(target.fullName, target.phone ?? '')}
            disabled={blocked || busy}
            submitLabel="Lưu thông tin người dùng"
            onSubmit={(v) =>
              save(() =>
                identityApi.updateUser(target.id, {
                  version: target.version,
                  fullName: v.fullName,
                  phone: v.phone,
                }),
              )
            }
          />
        </section>
      )}
      {can(user, 'USER_MANAGE_ROLE') && (
        <section className="content-panel identity-stack">
          <h2>Vai trò tài khoản</h2>
          {self && <p>Không thể thay đổi vai trò tài khoản của chính bạn.</p>}
          {!can(user, 'ROLE_READ') ? (
            <p>Bạn cần quyền xem vai trò để lựa chọn vai trò mới.</p>
          ) : roleQuery.isPending ? (
            <SectionLoadingState label="Đang tải vai trò tài khoản…" />
          ) : roleQuery.isError ? (
            <ErrorState
              error={roleQuery.error}
              onRetry={() => {
                void roleQuery.refetch()
              }}
            />
          ) : (
            <>
              <RoleSelection
                roles={roleQuery.data}
                selected={selected}
                onChange={setSelected}
                disabled={self || blocked || busy}
              />
              <Button
                disabled={self || blocked || busy || !selected.length}
                onClick={() => setConfirm('roles')}
              >
                Lưu vai trò
              </Button>
            </>
          )}
        </section>
      )}
      <section className="content-panel identity-stack">
        <h2>Trạng thái tài khoản</h2>
        {self && <p>Không thể khóa hoặc vô hiệu hóa tài khoản của chính bạn.</p>}
        <div className="identity-actions">
          {can(user, 'USER_LOCK') && (
            <Button
              variant="secondary"
              disabled={
                self ||
                blocked ||
                busy ||
                target.status === 'LOCKED' ||
                target.status === 'DISABLED'
              }
              onClick={() => setConfirm('lock')}
            >
              Khóa tài khoản
            </Button>
          )}
          {can(user, 'USER_UNLOCK') && (
            <Button
              variant="secondary"
              disabled={blocked || busy || target.status !== 'LOCKED'}
              onClick={() => setConfirm('unlock')}
            >
              Mở khóa tài khoản
            </Button>
          )}
          {can(user, 'USER_UPDATE') && (
            <Button
              variant="secondary"
              disabled={self || blocked || busy || target.status === 'DISABLED'}
              onClick={() => setConfirm('disable')}
            >
              Vô hiệu hóa tài khoản
            </Button>
          )}
        </div>
      </section>
      {failure && (
        <p role="alert" className="auth-alert">
          {failure}
        </p>
      )}
      {confirm && (
        <Confirmation
          title={labels[confirm] + '?'}
          description={
            confirm === 'unlock'
              ? 'Tài khoản được mở khóa có thể đăng nhập trở lại.'
              : 'Thay đổi này có thể kết thúc các phiên đăng nhập của tài khoản được chọn.'
          }
          onClose={() => setConfirm(null)}
          onConfirm={confirmAction}
        />
      )}
    </>
  )
}
