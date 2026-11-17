import type { User } from '@/shared/auth/types'

export const adminPermissions = [
  'USER_READ',
  'USER_CREATE',
  'USER_UPDATE',
  'USER_MANAGE_ROLE',
  'USER_LOCK',
  'USER_UNLOCK',
  'ROLE_READ',
  'ROLE_MANAGE',
]
export const adminRequiredPermissions = [
  'USER_READ',
  'USER_CREATE',
  'USER_UPDATE',
  'USER_DELETE',
  'USER_MANAGE_ROLE',
  'USER_LOCK',
  'USER_UNLOCK',
  'ROLE_READ',
  'ROLE_MANAGE',
]
export function can(user: User | null, permission: string) {
  return user?.permissions.includes(permission) ?? false
}
export function canAdmin(user: User | null) {
  return (
    !!user?.roles.includes('ADMIN') || adminPermissions.some((permission) => can(user, permission))
  )
}
export const userStatusLabels: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  LOCKED: 'Đã khóa',
  DISABLED: 'Đã vô hiệu hóa',
  PENDING_VERIFICATION: 'Chờ xác minh email',
}
