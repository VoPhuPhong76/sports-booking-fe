import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { courtsApi } from './api'
import { useCourtAvailability } from './queries'
import { env } from '@/shared/config/env'

const slot = {
  startTime: '08:00:00',
  endTime: '09:00:00',
  totalPrice: 100000,
  priceConfigured: true,
  closed: false,
  available: true,
  unavailableReason: null,
}
const availability = { courtId: 'court-id', date: '2030-01-02', currency: 'VND', slots: [slot] }
const envelope = (data: unknown) => Response.json({ code: 'SUCCESS', message: 'OK', data })
let client: QueryClient
function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => {
  client.clear()
  vi.unstubAllGlobals()
})

describe('public court availability', () => {
  it('requests the selected local date, encodes the court ID and forwards cancellation', async () => {
    const fetcher = vi.fn().mockResolvedValue(envelope(availability))
    vi.stubGlobal('fetch', fetcher)
    const controller = new AbortController()
    expect(await courtsApi.availability('court/id', '2030-01-02', controller.signal)).toEqual(
      availability,
    )
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(env.apiBaseUrl + '/courts/court%2Fid/availability?date=2030-01-02')
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
    controller.abort()
    expect(init.signal?.aborted).toBe(true)
  })

  it.each([
    { ...slot, available: undefined, unavailableReason: undefined },
    { ...slot, available: false, unavailableReason: null },
    { ...slot, available: true, unavailableReason: 'BOOKED' },
    { ...slot, available: false, unavailableReason: 'UNKNOWN' },
  ])(
    'rejects missing or inconsistent availability instead of enabling slots',
    async (invalidSlot) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(envelope({ ...availability, slots: [invalidSlot] })),
      )
      await expect(courtsApi.availability('court-id', availability.date)).rejects.toMatchObject({
        code: 'INVALID_RESPONSE',
      })
    },
  )

  it('does not reuse a previous day while a new availability request is loading', async () => {
    let release: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(envelope(availability))
        .mockImplementationOnce(
          () =>
            new Promise<Response>((resolve) => {
              release = resolve
            }),
        ),
    )
    const hook = renderHook(({ date }) => useCourtAvailability('court-id', date), {
      initialProps: { date: availability.date },
      wrapper: Wrapper,
    })
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true))
    hook.rerender({ date: '2030-01-03' })
    expect(hook.result.current.isPending).toBe(true)
    expect(hook.result.current.data).toBeUndefined()
    await act(async () => {
      release(envelope({ ...availability, date: '2030-01-03', slots: [] }))
    })
    await waitFor(() => expect(hook.result.current.data?.slots).toEqual([]))
  })
})
