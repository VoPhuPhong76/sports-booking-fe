import { expect, test, type Route } from '@playwright/test'
import { allPermissions } from './identity-fixture.js'

const id = '22222222-2222-4222-8222-222222222222'
type Screen = { path: string; api: string; role: 'guest' | 'CUSTOMER' | 'PROVIDER' | 'ADMIN' }
const screens: Screen[] = [
  { path: '/', api: '/sports', role: 'guest' },
  { path: '/courts', api: '/courts', role: 'guest' },
  { path: `/courts/${id}`, api: `/courts/${id}`, role: 'guest' },
  { path: '/account', api: '/users/me', role: 'CUSTOMER' },
  { path: '/bookings', api: '/bookings/me', role: 'CUSTOMER' },
  { path: `/bookings/${id}`, api: `/bookings/${id}`, role: 'CUSTOMER' },
  { path: '/payments', api: '/payments', role: 'CUSTOMER' },
  { path: `/payments/${id}`, api: `/payments/${id}`, role: 'CUSTOMER' },
  { path: `/payments/result?paymentId=${id}`, api: `/payments/${id}`, role: 'CUSTOMER' },
  { path: '/verify-email?token=test', api: '/auth/verify-email', role: 'guest' },
  { path: '/provider', api: '/provider/courts', role: 'PROVIDER' },
  { path: '/provider/courts', api: '/provider/courts', role: 'PROVIDER' },
  { path: '/provider/courts/new', api: '/sports', role: 'PROVIDER' },
  { path: `/provider/courts/${id}/edit`, api: `/provider/courts/${id}`, role: 'PROVIDER' },
  { path: `/provider/courts/${id}/images`, api: `/provider/courts/${id}/images`, role: 'PROVIDER' },
  { path: `/provider/courts/${id}/schedule`, api: `/provider/courts/${id}`, role: 'PROVIDER' },
  { path: '/provider/schedule', api: '/provider/courts', role: 'PROVIDER' },
  { path: '/provider/reviews', api: '/provider/courts', role: 'PROVIDER' },
  { path: '/provider/bookings', api: '/bookings', role: 'PROVIDER' },
  { path: '/provider/payments', api: '/payments', role: 'PROVIDER' },
  { path: '/admin', api: '/bookings', role: 'ADMIN' },
  { path: '/admin/users', api: '/users', role: 'ADMIN' },
  { path: `/admin/users/${id}`, api: `/users/${id}`, role: 'ADMIN' },
  { path: '/admin/users/new', api: '/roles', role: 'ADMIN' },
  { path: '/admin/roles', api: '/roles', role: 'ADMIN' },
  { path: '/admin/roles/PROVIDER', api: '/roles/PROVIDER', role: 'ADMIN' },
  { path: '/admin/permissions', api: '/permissions', role: 'ADMIN' },
  { path: '/admin/sports', api: '/admin/sports', role: 'ADMIN' },
  { path: '/admin/reviews', api: '/admin/reviews', role: 'ADMIN' },
  { path: '/admin/recommendations', api: '/admin/recommendations', role: 'ADMIN' },
  { path: '/admin/refunds', api: '/payments/refunds', role: 'ADMIN' },
  { path: `/admin/refunds/${id}`, api: `/payments/refunds/${id}`, role: 'ADMIN' },
]

for (const screen of screens) {
  test(`one initial loader settles on API error at ${screen.path}`, async ({ page }) => {
    await page.addInitScript(
      ({ role, permissions }) => {
        if (role !== 'guest') {
          localStorage.setItem(
            'sports-booking.auth-session',
            JSON.stringify({
              accessToken: 'test-access',
              refreshToken: 'test-refresh',
              tokenType: 'Bearer',
              expiresIn: 900,
              accessExpiresAt: Date.now() + 900_000,
              user: {
                id: '11111111-1111-4111-8111-111111111111',
                email: 'test@example.com',
                fullName: 'Người dùng thử',
                phone: null,
                status: 'ACTIVE',
                roles: [role],
                permissions,
              },
            }),
          )
        }
        const state = window as typeof window & { loadingMounts: number }
        state.loadingMounts = 0
        const seen = new Set<Element>()
        new MutationObserver((mutations) => {
          for (const mutation of mutations)
            for (const node of mutation.addedNodes) {
              if (!(node instanceof Element)) continue
              const overlay = node.matches('.page-loading-overlay')
                ? node
                : node.querySelector('.page-loading-overlay')
              if (overlay && !seen.has(overlay)) {
                seen.add(overlay)
                state.loadingMounts++
              }
            }
        }).observe(document, { childList: true, subtree: true })
      },
      { role: screen.role, permissions: allPermissions },
    )
    const primary: Route[] = []
    let released = false
    const failure = {
      status: 400,
      json: { code: 'BAD_REQUEST', message: 'Không tải được dữ liệu thử nghiệm', status: 400 },
    }
    await page.route('**/api/v1/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
      if (path === screen.api) {
        if (released) return route.fulfill(failure)
        primary.push(route)
        return
      }
      if (path.includes('/notifications')) return route.fulfill({ status: 204 })
      return route.fulfill(failure)
    })
    await page.goto(screen.path, { waitUntil: 'domcontentloaded' })
    await expect.poll(() => primary.length).toBeGreaterThan(0)
    await expect(page.locator('.page-loading-overlay')).toBeVisible()
    expect(
      await page.evaluate(
        () => (window as typeof window & { loadingMounts: number }).loadingMounts,
      ),
    ).toBe(1)
    released = true
    await Promise.all(primary.map((route) => route.fulfill(failure)))
    await expect(page.locator('.page-loading-overlay')).toHaveCount(0)
    await expect(page.locator('.loading-dots')).toHaveCount(0)
    await expect(page.locator('.app-content')).not.toHaveAttribute('inert')
    expect(
      await page.evaluate(
        () => (window as typeof window & { loadingMounts: number }).loadingMounts,
      ),
    ).toBe(1)
  })
}
