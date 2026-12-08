import type { User } from './types'
import { can, canAdmin } from '@/features/identity/access'

export function isAdminPath(path: string) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false
  const pathname = new URL(path, 'https://workspace.invalid').pathname
  return pathname === '/admin' || pathname.startsWith('/admin/')
}

export function isProviderPath(path: string) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false
  const pathname = new URL(path, 'https://workspace.invalid').pathname
  return pathname === '/provider' || pathname.startsWith('/provider/')
}

export function loginDestination(user: User, returnPath?: string) {
  if (user.roles.includes('ADMIN')) {
    return returnPath && isAdminPath(returnPath) && !returnPath.startsWith('/admin/login')
      ? returnPath
      : '/admin'
  }
  if (user.roles.includes('PROVIDER') && !user.roles.includes('CUSTOMER') && !returnPath) {
    return '/provider'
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

export function providerDestination(pathname: string, search = '') {
  if (pathname === '/management') return '/provider/bookings' + search
  if (/^\/management\/(bookings|payments)$/.test(pathname))
    return pathname.replace('/management/', '/provider/') + search
  return '/provider'
}

export function workspacePaths(admin: boolean, provider = false) {
  const inProvider = !admin && provider
  const prefix = admin ? '/admin' : inProvider ? '/provider' : ''
  return {
    admin,
    provider: inProvider,
    home: admin ? '/admin' : inProvider ? '/provider' : '/',
    login: admin ? '/admin/login' : '/login',
    forgotPassword: (admin ? '/admin' : '') + '/forgot-password',
    resetPassword: (admin ? '/admin' : '') + '/reset-password',
    account: prefix + '/account',
    security: prefix + '/account/security',
    bookings: prefix + '/bookings',
    payments: prefix + '/payments',
    management: admin ? '/admin' : inProvider ? '/provider' : '/management',
    booking: (id: string) => prefix + '/bookings/' + encodeURIComponent(id),
    payment: (id: string) => prefix + '/payments/' + encodeURIComponent(id),
  }
}
