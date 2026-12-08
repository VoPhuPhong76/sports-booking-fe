import { expect, test, type Route } from '@playwright/test'

test('keeps one continuous loader across route, session, courts and schedule requests', async ({
  page,
}) => {
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'provider@example.com',
    fullName: 'Chủ sân thử nghiệm',
    phone: null,
    status: 'ACTIVE',
    roles: ['PROVIDER'],
    permissions: [],
  }
  const tokens = {
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
    user,
  }
  const court = {
    id: '22222222-2222-4222-8222-222222222222',
    ownerId: user.id,
    sportId: '33333333-3333-4333-8333-333333333333',
    sportName: 'Cầu lông',
    name: 'Sân thử nghiệm',
    address: '12 Đường A',
    city: 'TP Hồ Chí Minh',
    ward: null,
    description: null,
    status: 'ACTIVE',
    amenities: [],
    rules: null,
    images: [],
    coverImageUrl: null,
  }
  await page.addInitScript((stored) => {
    localStorage.setItem(
      'sports-booking.auth-session',
      JSON.stringify({ ...stored, accessExpiresAt: 0 }),
    )
    const state = window as typeof window & {
      loadingTransitions: { mounted: number; removed: number }
      firstSpinner: Element | null
    }
    state.loadingTransitions = { mounted: 0, removed: 0 }
    state.firstSpinner = null
    const seen = new Set<Element>()
    const removed = new Set<Element>()
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue
          const overlay = node.matches('.page-loading-overlay')
            ? node
            : node.querySelector('.page-loading-overlay')
          if (overlay && !seen.has(overlay)) {
            seen.add(overlay)
            state.loadingTransitions.mounted++
            state.firstSpinner ??= overlay.querySelector('.loading-dots')
          }
        }
        for (const node of mutation.removedNodes) {
          if (!(node instanceof Element)) continue
          const overlay = node.matches('.page-loading-overlay')
            ? node
            : node.querySelector('.page-loading-overlay')
          if (overlay && !removed.has(overlay)) {
            removed.add(overlay)
            state.loadingTransitions.removed++
          }
        }
      }
    }).observe(document, { childList: true, subtree: true })
  }, tokens)

  let moduleRequest: Route | undefined
  let refreshRequest: Route | undefined
  let courtsRequest: Route | undefined
  let availabilityRequest: Route | undefined
  let closuresRequest: Route | undefined
  await page.route('**/src/features/provider/pages/provider-schedule-page.tsx*', (route) => {
    moduleRequest = route
  })
  const envelope = (data: unknown) => ({
    code: 'SUCCESS',
    message: 'OK',
    data,
    timestamp: '',
    path: '',
  })
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/refresh')) {
      refreshRequest = route
      return
    }
    if (path.endsWith('/provider/courts')) {
      courtsRequest = route
      return
    }
    if (path.endsWith('/availability')) {
      availabilityRequest = route
      return
    }
    if (path.endsWith('/closures')) {
      closuresRequest = route
      return
    }
    if (path.includes('/notifications'))
      return route.fulfill({ json: envelope({ unreadCount: 0 }) })
    return route.fulfill({ status: 404, json: { code: 'NOT_FOUND', message: 'Not found' } })
  })
  const assertSameLoader = async () => {
    await expect(page.locator('.page-loading-overlay')).toHaveCount(1)
    expect(
      await page.locator('.page-loading-overlay .loading-dots').evaluate((element) => {
        const state = window as typeof window & {
          firstSpinner: Element
          loadingTransitions: { mounted: number; removed: number }
        }
        return { same: state.firstSpinner === element, ...state.loadingTransitions }
      }),
    ).toEqual({ same: true, mounted: 1, removed: 0 })
  }

  await page.goto(`/provider/schedule?courtId=${court.id}&date=2026-12-08`, {
    waitUntil: 'domcontentloaded',
  })
  await expect.poll(() => Boolean(moduleRequest)).toBe(true)
  await expect(page.locator('.page-loading-overlay')).toBeVisible()
  await assertSameLoader()
  await moduleRequest!.continue()
  await expect.poll(() => Boolean(refreshRequest)).toBe(true)
  await assertSameLoader()
  await refreshRequest!.fulfill({ json: envelope(tokens) })
  await expect.poll(() => Boolean(courtsRequest)).toBe(true)
  await assertSameLoader()
  await courtsRequest!.fulfill({
    json: envelope({
      items: [court],
      pagination: {
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
        hasPrevious: false,
      },
    }),
  })
  await expect.poll(() => Boolean(availabilityRequest && closuresRequest)).toBe(true)
  await assertSameLoader()
  await availabilityRequest!.fulfill({
    json: envelope({ courtId: court.id, date: '2026-12-08', currency: 'VND', slots: [] }),
  })
  await assertSameLoader()
  await closuresRequest!.fulfill({ json: envelope([]) })
  await expect(page.getByRole('heading', { name: 'Lịch sân & Khung giờ theo ngày' })).toBeVisible()
  await expect(page.locator('.page-loading-overlay')).toHaveCount(0)
  await expect(page.locator('.app-content')).not.toHaveAttribute('inert')
  expect(
    await page.evaluate(
      () => (window as typeof window & { loadingTransitions: unknown }).loadingTransitions,
    ),
  ).toEqual({ mounted: 1, removed: 1 })
})
