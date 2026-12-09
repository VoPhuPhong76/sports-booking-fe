import { expect, test } from '@playwright/test'
import { envelope, setupIdentity, signIn, targetId } from './identity-fixture.js'

const photo = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8MsAAAAASUVORK5CYII=',
  'base64',
)
const uploadId = 'a1111111-1111-4111-8111-111111111111'

test('admin creates, filters and deactivates sports, with clear feedback when deletion is blocked', async ({
  page,
}) => {
  await setupIdentity(page)
  const saved = {
    id: targetId,
    code: 'PICKLEBALL',
    name: 'Pickleball',
    description: null,
    status: 'ACTIVE',
    imageUrl: null as string | null,
  }
  const storageUrl = 'https://account.r2.cloudflarestorage.com/bucket/sport.png?signature=test'
  await page.route(storageUrl, (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'image/png',
      body: photo,
    }),
  )
  await page.route('**/api/v1/uploads', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      purpose: 'SPORT_IMAGE',
      resourceId: targetId,
    })
    return route.fulfill({
      json: envelope({
        uploadId,
        uploadUrl: storageUrl,
        method: 'PUT',
        headers: { 'content-type': 'image/png' },
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      }),
    })
  })
  await page.route('**/api/v1/uploads/' + uploadId + '/complete', (route) =>
    route.fulfill({
      json: envelope({
        uploadId,
        contentType: 'image/png',
        sizeBytes: photo.length,
        status: 'READY',
      }),
    }),
  )
  let created = false
  const detail = '/api/v1/admin/sports/' + targetId
  await page.route('**/api/v1/admin/sports**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === saved.imageUrl) {
      return route.fulfill({ json: envelope({ url: storageUrl }) })
    }
    const status = url.searchParams.get('status')
    const keyword = url.searchParams.get('keyword') ?? ''
    const matches =
      created &&
      (!status || status === saved.status) &&
      saved.name.toLowerCase().includes(keyword.toLowerCase())
    return route.fulfill({
      json: envelope(url.pathname === detail ? saved : matches ? [saved] : []),
    })
  })
  await page.route('**/api/v1/sports**', (route) => {
    switch (route.request().method()) {
      case 'POST':
        expect(route.request().postDataJSON()).toMatchObject({
          code: 'PICKLEBALL',
          name: 'Pickleball',
        })
        created = true
        return route.fulfill({ status: 201, json: envelope(saved) })
      case 'PATCH':
        if (route.request().postDataJSON().uploadId === uploadId) {
          saved.imageUrl = detail + '/image/' + uploadId
        } else {
          saved.status = route.request().postDataJSON().status
        }
        return route.fulfill({ json: envelope(saved) })
      case 'DELETE':
        return route.fulfill({
          status: 409,
          json: { code: 'SPORT_IN_USE', message: 'Sport is assigned to one or more courts' },
        })
      default:
        return route.fulfill({
          json: envelope(created && saved.status === 'ACTIVE' ? [saved] : []),
        })
    }
  })

  await signIn(page)
  await page.goto('/admin')
  await page
    .getByRole('navigation', { name: 'Quản trị hệ thống' })
    .getByRole('link', { name: 'Quản lý môn thể thao' })
    .click()
  await expect(page).toHaveURL(/\/admin\/sports$/)
  await page.getByRole('button', { name: 'Thêm môn' }).click()
  await page.getByLabel('Mã môn', { exact: true }).fill('PICKLEBALL')
  await page.getByLabel('Tên môn', { exact: true }).fill('Pickleball')
  await page.getByRole('button', { name: 'Tạo môn', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Ảnh đại diện' })).toBeVisible()
  await page.getByRole('button', { name: 'Thêm ảnh Pickleball' }).click()
  await expect(page.getByRole('heading', { name: 'Ảnh đại diện' })).toBeFocused()
  await page.getByLabel('Chọn ảnh PNG hoặc JPEG').setInputFiles({
    name: 'sport.png',
    mimeType: 'image/png',
    buffer: photo,
  })
  await page.getByRole('button', { name: 'Tải ảnh lên', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Ảnh đại diện hiện tại' })).toBeVisible()
  await expect
    .poll(() =>
      page
        .getByRole('img', { name: 'Ảnh đại diện hiện tại' })
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0)
  await page.getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('INACTIVE')
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(page.getByRole('row', { name: /Pickleball.*Ngừng hoạt động/ })).toBeVisible()

  await page.getByLabel('Tên hoặc mã môn').fill('pickle')
  await page.getByRole('combobox', { name: 'Lọc trạng thái' }).selectOption('INACTIVE')
  await page.getByRole('button', { name: 'Lọc danh mục' }).click()
  await expect(page.getByLabel('Xóa Pickleball')).toBeVisible()
  const input = await page.getByLabel('Tên hoặc mã môn').boundingBox()
  const select = await page.getByLabel('Lọc trạng thái').boundingBox()
  const submit = await page.getByRole('button', { name: 'Lọc danh mục' }).boundingBox()
  expect(Math.abs(input!.y + input!.height - select!.y - select!.height)).toBeLessThan(2)
  expect(Math.abs(input!.y + input!.height - submit!.y - submit!.height)).toBeLessThan(2)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.setViewportSize({ width: 1280, height: 720 })
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByLabel('Xóa Pickleball').click()
  await expect(page.getByText('Môn này đã có sân sử dụng.', { exact: false })).toBeVisible()
})

test('provider creates a draft court from the active sports catalogue', async ({ page }) => {
  await setupIdentity(page, { role: 'PROVIDER' })
  await page.route('**/api/v1/sports', (route) =>
    route.fulfill({
      json: envelope([{ id: targetId, code: 'PICKLEBALL', name: 'Pickleball', description: null }]),
    }),
  )
  await page.route('**/api/v1/courts', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      sportId: targetId,
      name: 'Sân thử',
      address: '12 Đường A',
      city: 'TP Hồ Chí Minh',
      ward: null,
      description: null,
      amenities: [],
      rules: null,
    })
    return route.fulfill({ status: 201, json: envelope({ id: targetId }) })
  })
  await signIn(page)
  await page.goto('/provider/courts/new')
  await page.getByLabel('Môn thể thao').selectOption({ label: 'Pickleball' })
  await page.getByLabel('Tên sân').fill('Sân thử')
  await page.getByLabel('Địa chỉ').fill('12 Đường A')
  await page.getByLabel('Thành phố').fill('TP Hồ Chí Minh')
  await page.getByRole('button', { name: 'Tạo sân nháp' }).click()
  await expect(page).toHaveURL('/provider/courts')
})
