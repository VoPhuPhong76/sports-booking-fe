import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getMe } from '../api'
import { useAuth } from '@/shared/auth/use-auth'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { IdentityForm } from '@/features/identity/components/identity-form'
import { profileFields } from '@/features/identity/components/form-fields'
import { ConflictNotice } from '@/features/identity/components/conflict-notice'
import { can, userStatusLabels } from '@/features/identity/access'
import { updateMe } from '@/features/identity/api'
import { profileSchema, versionSchema } from '@/features/identity/schemas'
import { ApiError } from '@/shared/api/errors'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function Component() {
  const workspace = useWorkspace()
  const auth = useAuth()
  const client = useQueryClient()
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState('')
  const key = ['account', auth.user?.id]
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getMe(signal),
  })
  usePageLoading(query.isLoading)
  if (query.isPending) return <SectionLoadingState label="Đang tải tài khoản…" />
  if (query.isError)
    return (
      <div className="container page-container">
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch()
          }}
        />
      </div>
    )
  return (
    <div className="container page-container narrow-page identity-stack">
      <p className="eyebrow">TÀI KHOẢN CỦA BẠN</p>
      <h1>Thông tin cá nhân</h1>
      <section className="content-panel account-panel">
        <h2>{query.data.fullName}</h2>
        <dl className="info-list">
          <div>
            <dt>Email</dt>
            <dd>{query.data.email}</dd>
          </div>
          <div>
            <dt>Số điện thoại</dt>
            <dd>{query.data.phone || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>{userStatusLabels[query.data.status] ?? query.data.status}</dd>
          </div>
          <div>
            <dt>Vai trò</dt>
            <dd>{query.data.roles.join(', ')}</dd>
          </div>
        </dl>
      </section>
      {can(auth.user, 'USER_UPDATE_SELF') && (
        <section className="content-panel identity-stack">
          <h2>Cập nhật thông tin</h2>
          {conflict && (
            <ConflictNotice
              busy={query.isFetching}
              onReload={() => {
                void query.refetch().then((result) => {
                  if (result.isSuccess) {
                    setConflict(false)
                    setNotice('Đã tải thông tin mới. Vui lòng kiểm tra trước khi lưu.')
                  }
                })
              }}
            />
          )}
          <IdentityForm
            key={query.data.version}
            name="profile"
            schema={profileSchema}
            fields={profileFields(query.data.fullName, query.data.phone ?? '')}
            submitLabel="Lưu thông tin"
            disabled={conflict}
            onSubmit={async (v) => {
              setNotice('')
              try {
                const saved = await updateMe({
                  version: versionSchema.parse(query.data.version),
                  fullName: v.fullName,
                  phone: v.phone,
                })
                client.setQueryData(key, saved)
                setNotice('Đã cập nhật thông tin cá nhân.')
              } catch (error) {
                if (error instanceof ApiError && error.code === 'OPTIMISTIC_LOCK_CONFLICT')
                  setConflict(true)
                throw error
              }
            }}
          />
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
      <Link className="button button-secondary" to={workspace.security}>
        Bảo mật và phiên đăng nhập
      </Link>
    </div>
  )
}
