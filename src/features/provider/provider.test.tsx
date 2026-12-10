import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bookingsApi } from '@/features/bookings/api'
import type { Booking } from '@/features/bookings/types'
import { courtsApi } from '@/features/courts/api'
import { courtImagesApi } from '@/features/courts/image-api'
import type { Court } from '@/features/courts/types'
import { notificationsApi } from '@/features/notifications/api'
import { paymentsApi } from '@/features/payments/api'
import { reviewsApi } from '@/features/reviews/api'
import * as apiClient from '@/shared/api/client'
import { ApiError } from '@/shared/api/errors'
import { env } from '@/shared/config/env'
import { session } from '@/shared/auth/session'
import type { TokenResponse } from '@/shared/auth/types'
import { ToastViewport } from '@/shared/components/composite/toast'
import { providerApi } from './api'
import { Component as ProviderLayout } from './components/provider-layout'
import { Component as CourtScheduleConfigPage } from './pages/court-schedule-config-page'
import { Component as CreateCourtPage } from './pages/create-court-page'
import { Component as EditCourtPage } from './pages/edit-court-page'
import { Component as ProviderCourtsPage } from './pages/provider-courts-page'
import { Component as ProviderDashboardPage } from './pages/provider-dashboard-page'
import { Component as ProviderReviewsPage } from './pages/provider-reviews-page'
import { Component as ProviderSchedulePage } from './pages/provider-schedule-page'

const providerTokens: TokenResponse = {
  accessToken: 'provider-access',
  refreshToken: 'provider-refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'provider@example.com',
    fullName: 'Chủ Sân Minh',
    phone: null,
    status: 'ACTIVE',
    roles: ['PROVIDER'],
    permissions: [],
  },
}

const sampleCourts: Court[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    ownerId: providerTokens.user.id,
    sportId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    sportName: 'Cầu lông',
    name: 'Sân Thảo Điền',
    address: '12 Xuân Thủy',
    city: 'TP.HCM',
    ward: 'Thảo Điền',
    description: 'Sân thảm chuẩn thi đấu',
    status: 'ACTIVE',
    amenities: ['Wifi', 'Giữ xe'],
    rules: null,
    images: [
      { id: '11111111-2222-4333-8444-555555555555', url: '/img.png', cover: true, displayOrder: 0 },
    ],
    coverImageUrl: '/img.png',
  },
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    ownerId: providerTokens.user.id,
    sportId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    sportName: 'Pickleball',
    name: 'Sân Quận 7 Nháp',
    address: '88 Nguyễn Văn Linh',
    city: 'TP.HCM',
    ward: null,
    description: null,
    status: 'DRAFT',
    amenities: [],
    rules: null,
    images: [],
    coverImageUrl: null,
  },
]

const emptyPagination = {
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0,
  hasNext: false,
  hasPrevious: false,
}

let client: QueryClient

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function renderProvider(initialPath: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/provider',
        element: <ProviderLayout />,
        children: [
          { index: true, element: <ProviderDashboardPage /> },
          { path: 'courts', element: <ProviderCourtsPage /> },
          { path: 'courts/new', element: <CreateCourtPage /> },
          { path: 'courts/:id/edit', element: <EditCourtPage /> },
          { path: 'courts/:id/schedule', element: <CourtScheduleConfigPage /> },
          { path: 'courts/:id/images', element: <div>Images Stub</div> },
          { path: 'schedule', element: <ProviderSchedulePage /> },
          { path: 'reviews', element: <ProviderReviewsPage /> },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  )

  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <ToastViewport />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  session.clear()
  session.apply(providerTokens)
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  vi.spyOn(courtsApi, 'owned').mockResolvedValue({
    items: sampleCourts,
    pagination: { ...emptyPagination, totalElements: 2, totalPages: 1 },
  })
  vi.spyOn(courtImagesApi, 'content').mockRejectedValue(
    new Error('image preview disabled in unit test'),
  )
  vi.spyOn(providerApi, 'getClosures').mockResolvedValue([])
  vi.spyOn(notificationsApi, 'unread').mockResolvedValue({ unreadCount: 0 })
  vi.spyOn(apiClient, 'apiStream').mockRejectedValue(new Error('stream disabled in unit test'))
})

afterEach(() => {
  act(() => {
    client.clear()
    session.clear()
  })
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Provider Workspace & API Flows', () => {
  it('renders KPI metrics, draft warnings, and completes an ended CONFIRMED booking from Dashboard', async () => {
    const user = userEvent.setup()
    const endedBooking: Booking = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      bookingCode: 'BK-TODAY-01',
      customerId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      totalAmount: 180000,
      currency: 'VND',
      status: 'CONFIRMED',
      holdExpiresAt: '2020-01-01T00:00:00Z',
      confirmedAt: '2020-01-01T00:00:00Z',
      cancelledBy: null,
      cancelledAt: null,
      cancellationReason: null,
      completedAt: null,
      version: 1,
      createdAt: '2020-01-01T00:00:00Z',
      slots: [
        {
          id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          courtId: sampleCourts[0].id,
          startAt: '2020-01-01T08:00:00Z',
          endAt: '2020-01-01T09:00:00Z',
          priceAmount: 180000,
          currency: 'VND',
          status: 'CONFIRMED',
          version: 1,
        },
      ],
    }

    vi.spyOn(bookingsApi, 'list').mockImplementation(async (filters) => {
      if (filters?.date) {
        return {
          items: [endedBooking],
          pagination: { ...emptyPagination, totalElements: 1, totalPages: 1 },
        }
      }
      return { items: [], pagination: emptyPagination }
    })
    vi.spyOn(paymentsApi, 'list').mockResolvedValue({
      items: [],
      pagination: { ...emptyPagination, totalElements: 5, totalPages: 1 },
    })
    const completeSpy = vi.spyOn(bookingsApi, 'complete').mockResolvedValue({
      ...endedBooking,
      status: 'COMPLETED',
      completedAt: '2026-12-08T10:00:00Z',
    })

    renderProvider('/provider')

    expect(screen.getByRole('navigation', { name: 'Điều hướng kênh chủ sân' })).toBeInTheDocument()
    expect(await screen.findByText('Xin chào, Chủ Sân Minh')).toBeInTheDocument()
    expect(await screen.findByText('Sân cần hoàn thiện')).toBeInTheDocument()
    expect(screen.getAllByText('Sân Quận 7 Nháp').length).toBeGreaterThan(0)
    expect(await screen.findByText('BK-TODAY-01')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hoàn tất' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }))

    await waitFor(() => expect(completeSpy).toHaveBeenCalledWith(endedBooking.id))
  })

  it('filters owned courts and renders action menu in ProviderCourtsPage', async () => {
    const user = userEvent.setup()
    renderProvider('/provider/courts')

    expect(await screen.findByText('Sân Thảo Điền')).toBeInTheDocument()
    expect(screen.getByText('Sân Quận 7 Nháp')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'DRAFT')
    expect(screen.queryByText('Sân Thảo Điền')).not.toBeInTheDocument()
    expect(screen.getByText('Sân Quận 7 Nháp')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Thao tác Sân Quận 7 Nháp' }))
    expect(screen.getByRole('menuitem', { name: 'Chỉnh sửa thông tin' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Quản lý ảnh/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Lịch & khung giờ' })).toBeInTheDocument()
  })

  it('navigates directly to EditCourtPage via the visible edit button in ProviderCourtsPage', async () => {
    const user = userEvent.setup()
    vi.spyOn(courtsApi, 'ownedDetail').mockResolvedValue({ ...sampleCourts[0], version: 2 })
    vi.spyOn(courtsApi, 'sports').mockResolvedValue([
      { id: sampleCourts[0].sportId, code: 'BADMINTON', name: 'Cầu lông', description: null },
    ])

    renderProvider('/provider/courts')

    const editButton = await screen.findByRole('link', { name: 'Sửa Sân Thảo Điền' })
    await user.click(editButton)

    expect(
      await screen.findByRole('heading', { name: 'Chỉnh sửa thông tin sân' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Điều hướng chi tiết sân' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Hình ảnh sân (1/10)' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Tên sân/)).toHaveValue('Sân Thảo Điền')
  })

  it('calls GET /provider/courts/{id} and PUT /courts/{id} with version preserved', async () => {
    const ownedCourt: Court = {
      ...sampleCourts[0],
      version: 0,
      rules: 'Mang giày thể thao',
    }
    const updatedCourt: Court = {
      ...ownedCourt,
      name: 'Sân Thảo Điền Mới',
      version: 1,
    }
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: ownedCourt }))
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: updatedCourt }))
    vi.stubGlobal('fetch', fetchSpy)

    try {
      const loaded = await courtsApi.ownedDetail(ownedCourt.id)
      expect(loaded).toEqual(ownedCourt)

      const payload = {
        version: 0,
        sportId: ownedCourt.sportId,
        name: 'Sân Thảo Điền Mới',
        address: ownedCourt.address,
        city: ownedCourt.city,
        ward: ownedCourt.ward,
        description: ownedCourt.description,
        amenities: ownedCourt.amenities,
        rules: ownedCourt.rules,
      }
      const saved = await providerApi.updateCourt(ownedCourt.id, payload)
      expect(saved).toEqual(updatedCourt)

      const [getUrl, getInit] = fetchSpy.mock.calls[0] as [string, RequestInit]
      expect(getUrl).toBe(`${env.apiBaseUrl}/provider/courts/${ownedCourt.id}`)
      expect(getInit.method).toBe('GET')
      expect(new Headers(getInit.headers).get('Authorization')).toBe('Bearer provider-access')

      const [putUrl, putInit] = fetchSpy.mock.calls[1] as [string, RequestInit]
      expect(putUrl).toBe(`${env.apiBaseUrl}/courts/${ownedCourt.id}`)
      expect(putInit.method).toBe('PUT')
      expect(new Headers(putInit.headers).get('Authorization')).toBe('Bearer provider-access')
      expect(JSON.parse(String(putInit.body))).toEqual(payload)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it(
    'loads owned court, edits all fields including amenities, and increments version on save',
    { timeout: 15_000 },
    async () => {
      const user = userEvent.setup()
      const sportA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      const sportB = '22222222-2222-4222-8222-222222222222'
      const initialCourt: Court = {
        ...sampleCourts[0],
        version: 2,
        rules: 'Không hút thuốc trong sân',
      }
      const savedV3: Court = {
        ...initialCourt,
        sportId: sportB,
        sportName: 'Pickleball',
        name: 'Sân Thảo Điền VIP',
        address: '15 Xuân Thủy',
        city: 'TP. Hồ Chí Minh',
        ward: null,
        description: 'Mặt sân mới nâng cấp',
        amenities: ['Giữ xe', 'Mái che', 'Nước uống'],
        rules: 'Mang giày đế bằng',
        version: 3,
      }
      const savedV4: Court = {
        ...savedV3,
        name: 'Sân Thảo Điền VIP 2',
        version: 4,
      }

      vi.spyOn(courtsApi, 'ownedDetail').mockResolvedValue(initialCourt)
      vi.spyOn(courtsApi, 'sports').mockResolvedValue([
        { id: sportA, code: 'BADMINTON', name: 'Cầu lông', description: null },
        { id: sportB, code: 'PICKLEBALL', name: 'Pickleball', description: null },
      ])
      const updateSpy = vi
        .spyOn(providerApi, 'updateCourt')
        .mockResolvedValueOnce(savedV3)
        .mockResolvedValueOnce(savedV4)

      renderProvider(`/provider/courts/${initialCourt.id}/edit`)

      const nameInput = await screen.findByLabelText(/Tên sân/)
      expect(nameInput).toHaveValue('Sân Thảo Điền')
      expect(screen.getByLabelText(/Phường \/ Xã/)).toHaveValue('Thảo Điền')
      expect(screen.getByText('Wifi')).toBeInTheDocument()
      expect(screen.getByText('Giữ xe')).toBeInTheDocument()

      await user.selectOptions(screen.getByLabelText(/Môn thể thao/), sportB)
      await user.clear(nameInput)
      await user.type(nameInput, '  Sân Thảo Điền VIP  ')

      const addressInput = screen.getByLabelText(/Địa chỉ/)
      await user.clear(addressInput)
      await user.type(addressInput, '15 Xuân Thủy')

      const cityInput = screen.getByLabelText(/Thành phố/)
      await user.clear(cityInput)
      await user.type(cityInput, 'TP. Hồ Chí Minh')

      const wardInput = screen.getByLabelText(/Phường \/ Xã/)
      await user.clear(wardInput)

      const descriptionInput = screen.getByLabelText('Mô tả sân')
      await user.clear(descriptionInput)
      await user.type(descriptionInput, 'Mặt sân mới nâng cấp')

      await user.click(screen.getByRole('button', { name: 'Xóa tiện ích Wifi' }))
      const selectedAmenities = screen.getByLabelText('Danh sách tiện ích đã chọn')
      expect(within(selectedAmenities).queryByText('Wifi')).not.toBeInTheDocument()

      const amenityInput = screen.getByLabelText('Tiện ích sân')
      await user.type(amenityInput, 'Mái che{enter}')
      expect(within(selectedAmenities).getByText('Mái che')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /Nước uống/ }))

      const rulesInput = screen.getByLabelText('Nội quy sân')
      await user.clear(rulesInput)
      await user.type(rulesInput, 'Mang giày đế bằng')

      await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

      await waitFor(() =>
        expect(updateSpy).toHaveBeenNthCalledWith(
          1,
          initialCourt.id,
          {
            version: 2,
            sportId: sportB,
            name: 'Sân Thảo Điền VIP',
            address: '15 Xuân Thủy',
            city: 'TP. Hồ Chí Minh',
            ward: null,
            description: 'Mặt sân mới nâng cấp',
            amenities: ['Giữ xe', 'Mái che', 'Nước uống'],
            rules: 'Mang giày đế bằng',
          },
          providerTokens.user.id,
        ),
      )

      expect(await screen.findByText('Đã cập nhật thông tin sân')).toBeInTheDocument()

      await user.clear(nameInput)
      await user.type(nameInput, 'Sân Thảo Điền VIP 2')
      await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

      await waitFor(() =>
        expect(updateSpy).toHaveBeenNthCalledWith(
          2,
          initialCourt.id,
          expect.objectContaining({
            version: 3,
            name: 'Sân Thảo Điền VIP 2',
          }),
          providerTokens.user.id,
        ),
      )
    },
  )

  it('handles OPTIMISTIC_LOCK_CONFLICT by preserving edits and allowing reload of latest version', async () => {
    const user = userEvent.setup()
    const staleCourt: Court = {
      ...sampleCourts[0],
      version: 1,
    }
    const freshCourt: Court = {
      ...sampleCourts[0],
      name: 'Sân Thảo Điền (bản mới)',
      version: 4,
    }

    const detailSpy = vi
      .spyOn(courtsApi, 'ownedDetail')
      .mockResolvedValueOnce(staleCourt)
      .mockResolvedValue(freshCourt)
    vi.spyOn(courtsApi, 'sports').mockResolvedValue([
      { id: staleCourt.sportId, code: 'BADMINTON', name: 'Cầu lông', description: null },
    ])
    const updateSpy = vi
      .spyOn(providerApi, 'updateCourt')
      .mockRejectedValueOnce(
        new ApiError(
          409,
          'OPTIMISTIC_LOCK_CONFLICT',
          'Resource was modified by another request; reload and retry',
        ),
      )
      .mockResolvedValueOnce({
        ...freshCourt,
        name: 'Sân Thảo Điền Chốt',
        version: 5,
      })

    renderProvider(`/provider/courts/${staleCourt.id}/edit`)

    const nameInput = await screen.findByLabelText(/Tên sân/)
    await user.clear(nameInput)
    await user.type(nameInput, 'Sân Thảo Điền Đang Sửa')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(
      await screen.findByText(
        'Dữ liệu đã được người khác cập nhật. Vui lòng tải lại trước khi sửa tiếp.',
      ),
    ).toBeInTheDocument()
    expect(nameInput).toHaveValue('Sân Thảo Điền Đang Sửa')

    await user.click(screen.getByRole('button', { name: 'Tải lại dữ liệu mới nhất' }))

    await waitFor(() => expect(nameInput).toHaveValue('Sân Thảo Điền (bản mới)'))
    expect(detailSpy).toHaveBeenCalledWith(staleCourt.id, expect.any(AbortSignal))

    await user.clear(nameInput)
    await user.type(nameInput, 'Sân Thảo Điền Chốt')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() =>
      expect(updateSpy).toHaveBeenNthCalledWith(
        2,
        staleCourt.id,
        expect.objectContaining({
          version: 4,
          name: 'Sân Thảo Điền Chốt',
        }),
        providerTokens.user.id,
      ),
    )
  })

  it('validates required court fields before calling PUT /courts/{id}', async () => {
    const user = userEvent.setup()
    const ownedCourt: Court = { ...sampleCourts[0], version: 0 }

    vi.spyOn(courtsApi, 'ownedDetail').mockResolvedValue(ownedCourt)
    vi.spyOn(courtsApi, 'sports').mockResolvedValue([
      { id: ownedCourt.sportId, code: 'BADMINTON', name: 'Cầu lông', description: null },
    ])
    const updateSpy = vi.spyOn(providerApi, 'updateCourt')

    renderProvider(`/provider/courts/${ownedCourt.id}/edit`)

    const nameInput = await screen.findByLabelText(/Tên sân/)
    await user.clear(nameInput)
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(
      await screen.findByText('Vui lòng điền đầy đủ môn thể thao, tên sân, địa chỉ và thành phố.'),
    ).toBeInTheDocument()
    expect(updateSpy).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Khôi phục' }))
    expect(nameInput).toHaveValue('Sân Thảo Điền')
  })

  it('creates a draft court with optional ward, description, amenities and rules', async () => {
    const user = userEvent.setup()
    const sportId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    const createdCourt: Court = {
      ...sampleCourts[1],
      ward: 'Tân Phong',
      description: 'Sân ngoài trời thoáng mát',
      amenities: ['Bãi giữ xe'],
      rules: 'Mang giày chuyên dụng',
      version: 0,
    }
    vi.spyOn(courtsApi, 'sports').mockResolvedValue([
      { id: sportId, code: 'PICKLEBALL', name: 'Pickleball', description: null },
    ])
    const createSpy = vi.spyOn(providerApi, 'createCourt').mockResolvedValue(createdCourt)

    renderProvider('/provider/courts/new')

    await user.selectOptions(await screen.findByLabelText(/Môn thể thao/), sportId)
    await user.type(screen.getByLabelText(/Tên sân/), 'Sân Quận 7 Nháp')
    await user.type(screen.getByLabelText(/Địa chỉ/), '88 Nguyễn Văn Linh')
    await user.type(screen.getByLabelText(/Thành phố/), 'TP.HCM')
    await user.type(screen.getByLabelText(/Phường \/ Xã/), 'Tân Phong')
    await user.type(screen.getByLabelText('Mô tả sân'), 'Sân ngoài trời thoáng mát')
    await user.click(screen.getByRole('button', { name: /Bãi giữ xe/ }))
    await user.type(screen.getByLabelText('Nội quy sân'), 'Mang giày chuyên dụng')

    await user.click(screen.getByRole('button', { name: 'Tạo sân nháp' }))

    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        {
          sportId,
          name: 'Sân Quận 7 Nháp',
          address: '88 Nguyễn Văn Linh',
          city: 'TP.HCM',
          ward: 'Tân Phong',
          description: 'Sân ngoài trời thoáng mát',
          amenities: ['Bãi giữ xe'],
          rules: 'Mang giày chuyên dụng',
        },
        providerTokens.user.id,
      ),
    )
    expect(await screen.findByText('Images Stub')).toBeInTheDocument()
  })

  it('publishes a DRAFT court via POST /courts/{id}/publish from ProviderCourtsPage', async () => {
    const user = userEvent.setup()
    const draftCourt = sampleCourts[1]
    const publishedCourt: Court = { ...draftCourt, status: 'ACTIVE', version: 1 }

    const fetchSpy = vi
      .fn()
      .mockResolvedValue(Response.json({ code: 'SUCCESS', message: 'OK', data: publishedCourt }))
    vi.stubGlobal('fetch', fetchSpy)

    try {
      renderProvider('/provider/courts')

      const publishButtons = await screen.findAllByRole('button', { name: 'Công bố' })
      expect(publishButtons).toHaveLength(1)
      await user.click(publishButtons[0])

      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Xác nhận công bố' }))

      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1))
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
      expect(url).toBe(`${env.apiBaseUrl}/courts/${draftCourt.id}/publish`)
      expect(init.method).toBe('POST')
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer provider-access')
      expect(await screen.findByText('Đã công bố sân')).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('integrates operating hours, price rules, and closures HTTP endpoints and UI flows', async () => {
    vi.setSystemTime(new Date('2026-12-08T02:00:00Z'))
    const user = userEvent.setup()
    const courtId = sampleCourts[0].id
    const closureId = '99999999-9999-4999-8999-999999999999'

    vi.spyOn(courtsApi, 'ownedDetail').mockResolvedValue({ ...sampleCourts[0], version: 2 })
    vi.spyOn(providerApi, 'getOperatingHours').mockResolvedValue([
      {
        dayOfWeek: 'MONDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
    ])
    const saveHoursSpy = vi.spyOn(providerApi, 'updateOperatingHours').mockResolvedValue([
      {
        dayOfWeek: 'MONDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
      {
        dayOfWeek: 'TUESDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
      {
        dayOfWeek: 'WEDNESDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
      {
        dayOfWeek: 'THURSDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
      {
        dayOfWeek: 'FRIDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
      {
        dayOfWeek: 'SATURDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
      {
        dayOfWeek: 'SUNDAY',
        openingTime: '06:00:00',
        closingTime: '22:00:00',
        slotDurationMinutes: 60,
      },
    ])

    vi.spyOn(providerApi, 'getPriceRules').mockResolvedValue([
      {
        dayOfWeek: 'MONDAY',
        startTime: '06:00:00',
        endTime: '17:00:00',
        pricePerHour: 100000,
      },
    ])
    const savePricesSpy = vi.spyOn(providerApi, 'updatePriceRules').mockResolvedValue([
      {
        dayOfWeek: 'MONDAY',
        startTime: '06:00:00',
        endTime: '17:00:00',
        pricePerHour: 100000,
      },
      {
        dayOfWeek: 'MONDAY',
        startTime: '17:00:00',
        endTime: '22:00:00',
        pricePerHour: 150000,
      },
    ])

    const closureItem = {
      id: closureId,
      courtId,
      closureDate: '2026-12-08',
      startTime: '12:00:00',
      endTime: '14:00:00',
      reason: 'Bảo trì mặt sân',
    }
    vi.spyOn(providerApi, 'getClosures').mockResolvedValueOnce([]).mockResolvedValue([closureItem])
    const createClosureSpy = vi.spyOn(providerApi, 'createClosure').mockResolvedValue(closureItem)
    const deleteClosureSpy = vi.spyOn(providerApi, 'deleteClosure').mockResolvedValue(undefined)

    renderProvider(`/provider/courts/${courtId}/schedule?date=2026-12-08`)

    // 1. Operating hours
    expect(await screen.findByText('Giờ mở cửa hàng tuần')).toBeInTheDocument()
    expect(screen.getByText('16 khung/ngày')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Áp dụng cả tuần' }))
    expect(screen.getByText('7/7 ngày mở cửa')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lưu giờ mở cửa' }))

    await waitFor(() =>
      expect(saveHoursSpy).toHaveBeenCalledWith(
        courtId,
        {
          days: expect.arrayContaining([
            {
              dayOfWeek: 'MONDAY',
              openingTime: '06:00',
              closingTime: '22:00',
              slotDurationMinutes: 60,
            },
            {
              dayOfWeek: 'SUNDAY',
              openingTime: '06:00',
              closingTime: '22:00',
              slotDurationMinutes: 60,
            },
          ]),
        },
        providerTokens.user.id,
      ),
    )

    // 2. Price rules (including client overlap validation)
    await user.click(screen.getByRole('tab', { name: /Bảng giá/ }))
    expect(await screen.findByText('Bảng giá theo khung giờ')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Thêm khung giá' }))
    const start2 = screen.getByLabelText('Từ giờ (2)')
    const end2 = screen.getByLabelText('Đến giờ (2)')
    const price2 = screen.getByLabelText('Giá / giờ (VND) (2)')

    // Overlapping interval rejected client-side
    await user.clear(start2)
    await user.type(start2, '16:00')
    await user.clear(end2)
    await user.type(end2, '20:00')
    await user.click(screen.getByRole('button', { name: 'Lưu bảng giá' }))
    expect(
      await screen.findByText('Thứ 2: Khung 16:00–20:00 bị chồng lấn với khung 06:00–17:00.'),
    ).toBeInTheDocument()
    expect(savePricesSpy).not.toHaveBeenCalled()

    // Non-overlapping interval succeeds
    await user.clear(start2)
    await user.type(start2, '17:00')
    await user.clear(end2)
    await user.type(end2, '22:00')
    await user.clear(price2)
    await user.type(price2, '150000')
    await user.click(screen.getByRole('button', { name: 'Lưu bảng giá' }))

    await waitFor(() =>
      expect(savePricesSpy).toHaveBeenCalledWith(
        courtId,
        {
          rules: [
            { dayOfWeek: 'MONDAY', startTime: '06:00', endTime: '17:00', pricePerHour: 100000 },
            { dayOfWeek: 'MONDAY', startTime: '17:00', endTime: '22:00', pricePerHour: 150000 },
          ],
        },
        providerTokens.user.id,
      ),
    )

    // 3. Closures (create + delete)
    await user.click(screen.getByRole('tab', { name: /Đóng cửa tạm thời/ }))
    expect(await screen.findByText('Ngày 2026-12-08 chưa có lịch đóng cửa')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Lý do đóng cửa/), 'Bảo trì mặt sân')
    await user.click(screen.getByRole('button', { name: 'Thêm lịch đóng' }))

    await waitFor(() =>
      expect(createClosureSpy).toHaveBeenCalledWith(
        courtId,
        {
          closureDate: '2026-12-08',
          startTime: '12:00',
          endTime: '14:00',
          reason: 'Bảo trì mặt sân',
        },
        providerTokens.user.id,
      ),
    )

    expect(await screen.findByText('Bảo trì mặt sân')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Xóa lịch đóng cửa 12:00 – 14:00' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Xóa lịch đóng' }))

    await waitFor(() =>
      expect(deleteClosureSpy).toHaveBeenCalledWith(courtId, closureId, providerTokens.user.id),
    )
  })

  it('verifies HTTP contract for operating hours, price rules, and closures endpoints', async () => {
    vi.mocked(providerApi.getClosures).mockRestore()
    const courtId = sampleCourts[0].id
    const closureId = '99999999-9999-4999-8999-999999999999'
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: [] }))
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: [] }))
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: [] }))
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: [] }))
      .mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: 'OK', data: [] }))
      .mockResolvedValueOnce(
        Response.json({
          code: 'SUCCESS',
          message: 'OK',
          data: {
            id: closureId,
            courtId,
            closureDate: '2026-12-08',
            startTime: '12:00:00',
            endTime: '13:00:00',
            reason: 'Sự kiện',
          },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchSpy)

    try {
      await providerApi.getOperatingHours(courtId)
      await providerApi.updateOperatingHours(courtId, { days: [] })
      await providerApi.getPriceRules(courtId)
      await providerApi.updatePriceRules(courtId, { rules: [] })
      await providerApi.getClosures(courtId, '2026-12-08')
      await providerApi.createClosure(courtId, {
        closureDate: '2026-12-08',
        startTime: '12:00',
        endTime: '13:00',
        reason: 'Sự kiện',
      })
      await providerApi.deleteClosure(courtId, closureId)

      expect(fetchSpy.mock.calls.map(([url, init]) => [url, (init as RequestInit).method])).toEqual(
        [
          [`${env.apiBaseUrl}/provider/courts/${courtId}/operating-hours`, 'GET'],
          [`${env.apiBaseUrl}/provider/courts/${courtId}/operating-hours`, 'PUT'],
          [`${env.apiBaseUrl}/provider/courts/${courtId}/price-rules`, 'GET'],
          [`${env.apiBaseUrl}/provider/courts/${courtId}/price-rules`, 'PUT'],
          [`${env.apiBaseUrl}/provider/courts/${courtId}/closures?date=2026-12-08`, 'GET'],
          [`${env.apiBaseUrl}/provider/courts/${courtId}/closures`, 'POST'],
          [`${env.apiBaseUrl}/provider/courts/${courtId}/closures/${closureId}`, 'DELETE'],
        ],
      )
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps one initial schedule loader until all data settles, then loads only changed sections', async () => {
    vi.setSystemTime(new Date('2026-12-08T02:00:00Z'))
    const user = userEvent.setup()
    const owned = deferred<Awaited<ReturnType<typeof courtsApi.owned>>>()
    const availability = deferred<Awaited<ReturnType<typeof courtsApi.availability>>>()
    const closures = deferred<Awaited<ReturnType<typeof providerApi.getClosures>>>()
    vi.mocked(courtsApi.owned).mockReturnValueOnce(owned.promise)
    const availabilitySpy = vi
      .spyOn(courtsApi, 'availability')
      .mockReturnValue(availability.promise)
    vi.mocked(providerApi.getClosures).mockReturnValue(closures.promise)

    const { container } = renderProvider(
      `/provider/schedule?courtId=${sampleCourts[0].id}&date=2026-12-08`,
    )
    expect(screen.getByText('Đang tải lịch sân…')).toBeInTheDocument()
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
    expect(screen.queryByLabelText('Chọn sân')).not.toBeInTheDocument()

    await act(async () => owned.resolve({ items: sampleCourts, pagination: emptyPagination }))
    await waitFor(() => expect(availabilitySpy).toHaveBeenCalled())
    await waitFor(() => expect(providerApi.getClosures).toHaveBeenCalled())
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
    expect(
      screen.queryByRole('status', { name: 'Đang tải lịch đóng cửa…' }),
    ).not.toBeInTheDocument()

    const emptyAvailability = {
      courtId: sampleCourts[0].id,
      date: '2026-12-08',
      currency: 'VND',
      slots: [],
    }
    await act(async () => availability.resolve(emptyAvailability))
    expect(screen.getByText('Đang tải lịch sân…')).toBeInTheDocument()
    await act(async () => closures.resolve([]))
    expect(
      await screen.findByRole('heading', { name: 'Lịch sân & Khung giờ theo ngày' }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)

    const nextAvailability = deferred<Awaited<ReturnType<typeof courtsApi.availability>>>()
    const nextClosures = deferred<Awaited<ReturnType<typeof providerApi.getClosures>>>()
    availabilitySpy.mockReturnValue(nextAvailability.promise)
    vi.mocked(providerApi.getClosures).mockReturnValue(nextClosures.promise)
    await user.click(screen.getByRole('button', { name: 'Ngày xem lịch' }))
    await user.click(screen.getByRole('gridcell', { name: '09/12/2026' }))

    expect(
      screen.getByRole('heading', { name: 'Lịch sân & Khung giờ theo ngày' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Chọn sân' })).toBeEnabled()
    expect(screen.getByRole('status', { name: 'Đang tải khung giờ…' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Đang tải lịch đóng cửa…' })).toBeInTheDocument()
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)
    await act(async () => {
      nextAvailability.resolve({ ...emptyAvailability, date: '2026-12-09' })
      nextClosures.resolve([])
    })
    expect(await screen.findByText('Ngày 2026-12-09 chưa có lịch đóng cửa')).toBeInTheDocument()
  })

  it.each(['empty', 'draft', 'error'] as const)(
    'finishes initial schedule loading for %s courts',
    async (scenario) => {
      const availabilitySpy = vi.spyOn(courtsApi, 'availability')
      if (scenario === 'error')
        vi.mocked(courtsApi.owned).mockRejectedValue(new Error('Không tải được sân'))
      else
        vi.mocked(courtsApi.owned).mockResolvedValue({
          items: scenario === 'draft' ? [sampleCourts[1]] : [],
          pagination: emptyPagination,
        })
      const { container } = renderProvider('/provider/schedule')
      const expected =
        scenario === 'error'
          ? 'Chưa tải được dữ liệu'
          : scenario === 'draft'
            ? 'Sân đang ở trạng thái bản nháp'
            : 'Chưa có sân để xem lịch'
      expect(await screen.findByRole('heading', { name: expected })).toBeInTheDocument()
      expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)
      expect(availabilitySpy).not.toHaveBeenCalled()
    },
  )

  it.each(['hours', 'prices', 'closures'] as const)(
    'waits only for the active %s tab during initial schedule configuration loading',
    async (activeTab) => {
      const user = userEvent.setup()
      const hours = deferred<Awaited<ReturnType<typeof providerApi.getOperatingHours>>>()
      const prices = deferred<Awaited<ReturnType<typeof providerApi.getPriceRules>>>()
      const closures = deferred<Awaited<ReturnType<typeof providerApi.getClosures>>>()
      vi.spyOn(courtsApi, 'ownedDetail').mockResolvedValue(sampleCourts[0])
      vi.spyOn(providerApi, 'getOperatingHours').mockReturnValue(hours.promise)
      vi.spyOn(providerApi, 'getPriceRules').mockReturnValue(prices.promise)
      vi.mocked(providerApi.getClosures).mockReturnValue(closures.promise)

      const { container } = renderProvider(
        `/provider/courts/${sampleCourts[0].id}/schedule?tab=${activeTab}`,
      )
      expect(screen.getByText('Đang tải cấu hình lịch sân…')).toBeInTheDocument()
      expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
      await act(async () => {
        if (activeTab === 'hours') hours.resolve([])
        else if (activeTab === 'prices') prices.resolve([])
        else closures.resolve([])
      })
      expect(await screen.findByRole('heading', { name: sampleCourts[0].name })).toBeInTheDocument()
      expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)

      await user.click(
        screen.getByRole('tab', { name: activeTab === 'hours' ? /Bảng giá/ : /Giờ mở cửa/ }),
      )
      expect(
        screen.getByRole('status', {
          name: activeTab === 'hours' ? 'Đang tải bảng giá…' : 'Đang tải giờ mở cửa…',
        }),
      ).toBeInTheDocument()
      expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)
      await act(async () => {
        hours.resolve([])
        prices.resolve([])
        closures.resolve([])
      })
    },
  )

  it('uses one initial reviews loader and keeps the court filter available on later changes', async () => {
    const user = userEvent.setup()
    const reviews = deferred<Awaited<ReturnType<typeof reviewsApi.list>>>()
    const reviewsSpy = vi.spyOn(reviewsApi, 'list').mockReturnValue(reviews.promise)
    const { container } = renderProvider('/provider/reviews')
    expect(screen.getByText('Đang tải đánh giá sân…')).toBeInTheDocument()
    await waitFor(() => expect(reviewsSpy).toHaveBeenCalled())
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
    expect(screen.queryByRole('combobox', { name: 'Chọn sân' })).not.toBeInTheDocument()
    const emptyReviews = { averageStars: null, reviews: { items: [], pagination: emptyPagination } }
    await act(async () => reviews.resolve(emptyReviews))
    expect(await screen.findByRole('combobox', { name: 'Chọn sân' })).toBeEnabled()
    const nextReviews = deferred<Awaited<ReturnType<typeof reviewsApi.list>>>()
    reviewsSpy.mockReturnValue(nextReviews.promise)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Chọn sân' }), sampleCourts[1].id)
    expect(screen.getByRole('status', { name: 'Đang tải đánh giá…' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Chọn sân' })).toBeEnabled()
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)
    await act(async () => nextReviews.resolve(emptyReviews))
  })

  it('displays slot availability states and summary in ProviderSchedulePage', async () => {
    vi.spyOn(courtsApi, 'availability').mockResolvedValue({
      courtId: sampleCourts[0].id,
      date: '2026-12-08',
      currency: 'VND',
      slots: [
        {
          startTime: '08:00:00',
          endTime: '09:00:00',
          totalPrice: 120000,
          priceConfigured: true,
          closed: false,
          available: true,
          unavailableReason: null,
        },
        {
          startTime: '09:00:00',
          endTime: '10:00:00',
          totalPrice: 150000,
          priceConfigured: true,
          closed: false,
          available: false,
          unavailableReason: 'BOOKED',
        },
      ],
    })

    renderProvider(`/provider/schedule?courtId=${sampleCourts[0].id}&date=2026-12-08`)

    expect(await screen.findByText('08:00 – 09:00')).toBeInTheDocument()
    expect(screen.getByText('Còn trống')).toBeInTheDocument()
    expect(screen.getByText('Đã đặt')).toBeInTheDocument()
    expect(screen.getByText('Trống: 1')).toBeInTheDocument()
    expect(screen.getByText('Đã đặt: 1')).toBeInTheDocument()
  })

  it('lists reviews and submits provider reply in ProviderReviewsPage', async () => {
    const user = userEvent.setup()
    vi.spyOn(reviewsApi, 'list').mockResolvedValue({
      averageStars: 4.5,
      reviews: {
        items: [
          {
            id: '12121212-1212-4121-8121-121212121212',
            courtId: sampleCourts[0].id,
            stars: 5,
            comment: 'Sân sạch sẽ, ánh sáng tốt!',
            reply: null,
            createdAt: '2026-12-01T10:00:00Z',
            version: 0,
          },
        ],
        pagination: { ...emptyPagination, totalElements: 1, totalPages: 1 },
      },
    })
    const replySpy = vi.spyOn(reviewsApi, 'reply').mockResolvedValue({
      id: '12121212-1212-4121-8121-121212121212',
      courtId: sampleCourts[0].id,
      stars: 5,
      comment: 'Sân sạch sẽ, ánh sáng tốt!',
      reply: 'Cảm ơn bạn đã ủng hộ sân!',
      createdAt: '2026-12-01T10:00:00Z',
      version: 1,
    })

    renderProvider(`/provider/reviews?courtId=${sampleCourts[0].id}`)

    expect(await screen.findByText('4.5 / 5')).toBeInTheDocument()
    expect(screen.getByText('Sân sạch sẽ, ánh sáng tốt!')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Trả lời đánh giá' }))
    await user.type(screen.getByLabelText(/Phản hồi của chủ sân/), 'Cảm ơn bạn đã ủng hộ sân!')
    await user.click(screen.getByRole('button', { name: 'Gửi phản hồi' }))

    await waitFor(() =>
      expect(replySpy).toHaveBeenCalledWith(
        '12121212-1212-4121-8121-121212121212',
        0,
        'Cảm ơn bạn đã ủng hộ sân!',
      ),
    )
  })
})
