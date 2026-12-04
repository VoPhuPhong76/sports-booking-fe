import type { User } from './types'
import { can, canAdmin } from '@/features/identity/access'

export function isAdminPath(path: string) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false
  const pathname = new URL(path, 'https://workspace.invalid').pathname
  return pathname === '/admin' || pathname.startsWith('/admin/')
}

export function loginDestination(user: User, returnPath?: string) {
  if (user.roles.includes('ADMIN')) {
    return returnPath && isAdminPath(returnPath) && !returnPath.startsWith('/admin/login')
      ? returnPath
      : '/admin'
  }
  return returnPath ?? (canAdmin(user) && !can(user, 'USER_READ_SELF') ? '/admin' : '/account')
}

// Preserve legacy record links and filters while keeping ADMIN in its workspace.
export function adminDestination(pathname: string, search = '') {
  if (pathname === '/notifications') return '/admin'
  if (pathname === '/account' || pathname === '/account/security')
    return '/admin' + pathname + search
  if (pathname === '/management') return '/admin/bookings' + search
  if (/^\/management\/(bookings|payments)$/.test(pathname))
    return pathname.replace('/management/', '/admin/') + search
  if (['/payments/result', '/success', '/error', '/cancel'].includes(pathname)) {
    const id = new URLSearchParams(search).get('paymentId')
    return id ? '/admin/payments/' + encodeURIComponent(id) : '/admin/payments'
  }
  if (/^\/(bookings|payments)(\/[^/]+)?$/.test(pathname)) return '/admin' + pathname + search
  if (pathname === '/403') return '/admin/403'
  return '/admin'
}

export function workspacePaths(admin: boolean) {
  const prefix = admin ? '/admin' : ''
  return {
    admin,
    home: admin ? '/admin' : '/',
    login: admin ? '/admin/login' : '/login',
    forgotPassword: prefix + '/forgot-password',
    resetPassword: prefix + '/reset-password',
    account: prefix + '/account',
    security: prefix + '/account/security',
    bookings: prefix + '/bookings',
    payments: prefix + '/payments',
    management: admin ? '/admin' : '/management',
    booking: (id: string) => prefix + '/bookings/' + encodeURIComponent(id),
    payment: (id: string) => prefix + '/payments/' + encodeURIComponent(id),
  }
}
