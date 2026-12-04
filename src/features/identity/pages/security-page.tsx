import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { AuthPanel } from '../components/auth-panel'
import { IdentityForm } from '../components/identity-form'
import { passwordFields } from '../components/form-fields'
import { currentPasswordSchema, newPasswordSchema } from '../schemas'
import { changePassword, logoutAll, requestPasswordOtp } from '../api'
import { Confirmation } from '../components/confirmation'
import { Button } from '@/shared/components/button'
import { useCooldown } from '../hooks/use-cooldown'
import { useWorkspace } from '@/shared/hooks/use-workspace'
import { useAuth } from '@/shared/auth/use-auth'
import { can } from '../access'

export function Component() {
  const workspace = useWorkspace()
  const { user } = useAuth()
  const [requested, setRequested] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const cooldown = useCooldown()
  const client = useQueryClient()
  const navigate = useNavigate()
  function signedOut(notice: string) {
    client.clear()
    navigate(workspace.login, { replace: true, state: { notice } })
  }
  return (
    <AuthPanel title="Bảo mật tài khoản" publicLinks={false}>
      <h2>Đổi mật khẩu</h2>
      <p>
        Xác thực mật khẩu hiện tại để nhận OTP qua email. Sau khi đổi mật khẩu, bạn sẽ đăng xuất
        khỏi mọi thiết bị.
      </p>
      {!requested ? (
        <IdentityForm
          name="request-password-otp"
          schema={currentPasswordSchema}
          fields={[
            {
              name: 'currentPassword',
              label: 'Mật khẩu hiện tại',
              type: 'password',
              autoComplete: 'current-password',
            },
          ]}
          submitLabel={
            cooldown.remaining
              ? `Vui lòng đợi ${cooldown.remaining} giây`
              : 'Yêu cầu OTP đổi mật khẩu'
          }
          disabled={cooldown.remaining > 0}
          onSubmit={async (v) => {
            await requestPasswordOtp(v.currentPassword)
            setRequested(true)
            cooldown.start()
          }}
        />
      ) : (
        <>
          <p role="status">
            OTP đã được gửi đến email tài khoản. Mật khẩu mới cần 8–36 ký tự, có chữ và số.
          </p>
          <IdentityForm
            name="change-password"
            schema={newPasswordSchema}
            fields={passwordFields}
            submitLabel="Xác nhận đổi mật khẩu"
            onSubmit={async (v) => {
              await changePassword({ otp: v.otp, newPassword: v.newPassword })
              signedOut('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.')
            }}
          />
          <Button
            variant="ghost"
            disabled={cooldown.remaining > 0}
            onClick={() => setRequested(false)}
          >
            {cooldown.remaining
              ? `Yêu cầu lại sau ${cooldown.remaining} giây`
              : 'Xác thực lại để nhận OTP mới'}
          </Button>
        </>
      )}
      <hr />
      <h2>Phiên đăng nhập</h2>
      <p>Đăng xuất toàn bộ thiết bị sẽ kết thúc cả phiên đang sử dụng.</p>
      <Button variant="secondary" onClick={() => setConfirmLogout(true)}>
        Đăng xuất tất cả thiết bị
      </Button>
      <Link
        to={workspace.admin && !can(user, 'USER_READ_SELF') ? workspace.home : workspace.account}
      >
        {workspace.admin && !can(user, 'USER_READ_SELF')
          ? 'Quay lại tổng quan'
          : 'Quay lại tài khoản'}
      </Link>
      {confirmLogout && (
        <Confirmation
          title="Đăng xuất tất cả thiết bị?"
          description="Bạn sẽ cần đăng nhập lại trên mọi thiết bị."
          onClose={() => setConfirmLogout(false)}
          onConfirm={async () => {
            await client.cancelQueries()
            await logoutAll()
            signedOut('Đã đăng xuất toàn bộ thiết bị.')
          }}
        />
      )}
    </AuthPanel>
  )
}
