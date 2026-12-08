import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuth } from '@/shared/auth/use-auth'
import { ErrorState, SectionLoadingState } from '@/shared/components/page-state'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { ApiError } from '@/shared/api/errors'
import { IdentityForm } from '../components/identity-form'
import { profileFields } from '../components/form-fields'
import { RoleSelection } from '../components/role-selection'
import { emailSchema, fullNameSchema, phoneSchema } from '../schemas'
import { identityApi } from '../api'
import { can } from '../access'

const schema = z.object({ email: emailSchema, fullName: fullNameSchema, phone: phoneSchema })
export function Component() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [selected, setSelected] = useState<string[]>([])
  const [created, setCreated] = useState(false)
  const roles = useQuery({
    queryKey: ['identity', user?.id, 'roles'],
    queryFn: ({ signal }) => identityApi.roles(signal),
    enabled: can(user, 'ROLE_READ'),
  })
  usePageLoading(roles.isLoading)
  return (
    <div className="identity-stack">
      <h1>Tạo người dùng</h1>
      <p>
        Tài khoản được tạo ở trạng thái hoạt động. Hệ thống gửi mật khẩu tạm qua email; không cần
        nhập mật khẩu tại đây.
      </p>
      {!can(user, 'ROLE_READ') ? (
        <p role="alert">Bạn cần quyền xem vai trò để lựa chọn vai trò cho tài khoản mới.</p>
      ) : roles.isPending ? (
        <SectionLoadingState label="Đang tải danh sách vai trò…" />
      ) : roles.isError ? (
        <ErrorState
          error={roles.error}
          onRetry={() => {
            void roles.refetch()
          }}
        />
      ) : (
        <section className="content-panel">
          <IdentityForm
            key={String(created)}
            name="create-user"
            schema={schema}
            fields={[
              { name: 'email', label: 'Email', type: 'email', autoComplete: 'off' },
              ...profileFields(),
            ]}
            submitLabel="Tạo tài khoản và gửi email"
            onSubmit={async (v) => {
              if (!selected.length)
                throw new ApiError(400, 'ROLE_REQUIRED', 'Chọn ít nhất một vai trò.')
              const saved = await identityApi.createUser({
                email: v.email,
                fullName: v.fullName,
                phone: v.phone,
                roleCodes: selected,
              })
              await client.invalidateQueries({ queryKey: ['identity', user?.id, 'users'] })
              if (can(user, 'USER_READ'))
                navigate('/admin/users/' + saved.id, {
                  state: { notice: 'Đã tạo tài khoản. Mật khẩu tạm sẽ được gửi qua email.' },
                })
              else {
                setCreated(!created)
                setSelected([])
              }
            }}
          >
            <RoleSelection roles={roles.data} selected={selected} onChange={setSelected} />
          </IdentityForm>
        </section>
      )}
      {created && <p role="status">Đã tạo tài khoản. Mật khẩu tạm sẽ được gửi qua email.</p>}
    </div>
  )
}
