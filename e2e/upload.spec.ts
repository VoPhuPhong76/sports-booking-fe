import { expect, test, type Page } from '@playwright/test'

interface GalleryImage {
  id: string
  url: string
  cover: boolean
  displayOrder: number
  variants?: Record<
    string,
    {
      url: string
      width: number
      height: number
      sizeBytes: number
      contentType: string
    }
  >
}

const courtId = '22222222-2222-4222-8222-222222222222'
const uploadId = '33333333-3333-4333-8333-333333333333'
const imageId = '44444444-4444-4444-8444-444444444444'
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8MsAAAAASUVORK5CYII=',
  'base64',
)
const envelope = (data: unknown) => ({ code: 'SUCCESS', message: 'OK', data })
async function setup(
  page: Page,
  failFirstVerification = false,
  delivery: 'private' | 'cdn' = 'private',
) {
  const counts = { put: 0, complete: 0, attached: 0, get: 0, access: 0, cdn: 0 }
  let gallery: GalleryImage[] = []
  await page.route('https://cdn.example.com/**', (route) => {
    counts.cdn++
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({ contentType: 'image/png', body: png })
  })
  await page.route('https://account.r2.cloudflarestorage.com/**', async (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBeUndefined()
    expect(request.headers().cookie).toBeUndefined()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'PUT,GET,OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (request.method() === 'PUT') {
      counts.put++
      expect(request.headers()['content-type']).toBe('image/png')
      expect(request.postDataBuffer()).toEqual(png)
      return route.fulfill({ status: 200, headers })
    }
    counts.get++
    return route.fulfill({ status: 200, contentType: 'image/png', body: png, headers })
  })
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const method = route.request().method()
    if (path.endsWith('/auth/login') || path.endsWith('/auth/refresh'))
      return route.fulfill({
        json: envelope({
          accessToken: 'test-access',
          refreshToken: 'test-refresh',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: {
            id: '11111111-1111-4111-8111-111111111111',
            email: 'test@example.com',
            fullName: 'Provider',
            phone: null,
            status: 'ACTIVE',
            roles: ['PROVIDER'],
            permissions: [],
          },
        }),
      })
    if (path.endsWith('/uploads') && method === 'POST') {
      expect(route.request().postDataJSON()).toEqual({
        purpose: 'COURT_IMAGE',
        resourceId: courtId,
        fileName: 'court.png',
        contentType: 'image/png',
        sizeBytes: png.length,
      })
      return route.fulfill({
        status: 201,
        json: envelope({
          uploadId,
          uploadUrl: 'https://account.r2.cloudflarestorage.com/bucket/staging/test?signature=test',
          method: 'PUT',
          headers: { 'content-type': 'image/png' },
          expiresAt: new Date(Date.now() + 300000).toISOString(),
        }),
      })
    }
    if (path.endsWith('/uploads/' + uploadId + '/complete')) {
      counts.complete++
      expect(counts.put).toBe(1)
      if (failFirstVerification && counts.complete === 1)
        return route.fulfill({
          status: 503,
          json: { code: 'UPLOAD_UNAVAILABLE', message: 'Storage temporarily unavailable' },
        })
      return route.fulfill({
        json: envelope({
          uploadId,
          contentType: 'image/png',
          sizeBytes: png.length,
          status: 'READY',
        }),
      })
    }
    const imagesPath = '/api/v1/provider/courts/' + courtId + '/images'
    if (path === imagesPath && method === 'POST') {
      expect(counts.complete).toBeGreaterThan(0)
      expect(route.request().postDataJSON()).toEqual({ uploadId })
      counts.attached++
      gallery = [
        { id: imageId, url: imagesPath + '/' + imageId + '/content', cover: true, displayOrder: 0 },
      ]
      if (delivery === 'cdn') {
        const variants = Object.fromEntries(
          [
            ['thumbnail', 400],
            ['card', 800],
            ['detail', 1600],
          ].map(([name, width]) => [
            name,
            {
              url: `https://cdn.example.com/court-${width}.png`,
              width: Number(width),
              height: Number(width),
              sizeBytes: png.length,
              contentType: 'image/png',
            },
          ]),
        )
        gallery[0] = { ...gallery[0], url: variants.detail.url, variants }
      }
      return route.fulfill({ status: 201, json: envelope(gallery[0]) })
    }
    if (path === imagesPath && method === 'GET') return route.fulfill({ json: envelope(gallery) })
    if (path.endsWith('/images/' + imageId + '/access')) {
      counts.access++
      return route.fulfill({
        json: envelope({
          url: 'https://account.r2.cloudflarestorage.com/bucket/assets/image.png?signature=read',
        }),
      })
    }
    if (path.endsWith('/images/' + imageId + '/content'))
      return route.fulfill({
        status: 302,
        headers: {
          location:
            'https://account.r2.cloudflarestorage.com/bucket/assets/image.png?signature=read',
        },
      })
    if (path.endsWith('/images/' + imageId) && method === 'DELETE') {
      gallery = []
      return route.fulfill({ status: 204 })
    }
    if (path.startsWith('/api/v1/uploads/') && method === 'DELETE')
      return route.fulfill({ status: 204 })
    return route.fulfill({ status: 404, json: { code: 'NOT_FOUND', message: 'Not found' } })
  })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('test@example.com')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
  await page.goto('/provider/courts/' + courtId + '/images')
  await expect(page.getByRole('heading', { name: /^Ảnh sân \(\d+\/10 ảnh\)$/ })).toBeVisible()
  await page
    .getByLabel('Chọn ảnh PNG hoặc JPEG')
    .setInputFiles({ name: 'court.png', mimeType: 'image/png', buffer: png })
  return counts
}

test('uploads directly, verifies, attaches, privately previews and deletes an image', async ({
  page,
}) => {
  const counts = await setup(page)
  await page.getByRole('button', { name: 'Tải ảnh lên', exact: true }).click()
  await expect(page.getByText('Đã thêm ảnh.', { exact: true })).toBeVisible()
  await expect(page.getByAltText('Ảnh đại diện sân')).toBeVisible()
  await expect.poll(() => counts.get).toBe(1)
  expect(counts.put).toBe(1)
  expect(counts.attached).toBe(1)
  await page.getByRole('button', { name: 'Xóa ảnh', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Xóa ảnh sân' })
    .getByRole('button', { name: 'Xóa ảnh', exact: true })
    .click()
  await expect(page.getByRole('heading', { name: 'Sân chưa có ảnh', exact: true })).toBeVisible()
})

test('verification retry does not upload the bytes again', async ({ page }) => {
  const counts = await setup(page, true)
  await page.getByRole('button', { name: 'Tải ảnh lên', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Storage temporarily unavailable')
  expect(counts.attached).toBe(0)
  await page.getByRole('button', { name: 'Thử tải lại', exact: true }).click()
  await expect(page.getByText('Đã thêm ảnh.', { exact: true })).toBeVisible()
  expect(counts.put).toBe(1)
  expect(counts.complete).toBe(2)
  expect(counts.attached).toBe(1)
})

test('displays optimized CDN renditions after attachment without requesting private access', async ({
  page,
}) => {
  const counts = await setup(page, false, 'cdn')
  await page.getByRole('button', { name: 'Tải ảnh lên', exact: true }).click()
  const preview = page.getByAltText('Ảnh đại diện sân')
  await expect(preview).toBeVisible()
  await expect(preview).toHaveAttribute(
    'srcset',
    /court-400\.png 400w.*court-800\.png 800w.*court-1600\.png 1600w/,
  )
  await expect
    .poll(() => preview.evaluate((element) => (element as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
  expect(counts.cdn).toBeGreaterThan(0)
  expect(counts.access).toBe(0)
  expect(counts.get).toBe(0)
  expect(counts.put).toBe(1)
  expect(counts.attached).toBe(1)
})
