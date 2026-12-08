import { StrictMode, type ReactNode } from 'react'
import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { PageLoadingProvider } from '../page-loading-provider'
import { ErrorState, FullPageLoadingState, LoadingState, SectionLoadingState } from '../page-state'

function app(children: ReactNode) {
  return (
    <StrictMode>
      <PageLoadingProvider>{children}</PageLoadingProvider>
    </StrictMode>
  )
}

function SessionPending() {
  return <LoadingState fullPage label="Đang khôi phục phiên…" />
}

function DataPending() {
  return <LoadingState fullPage label="Đang tải lịch sân…" />
}

function QueryPage({ pending }: { pending: boolean }) {
  usePageLoading(pending)
  return (
    <>
      <h1>Danh sách sân</h1>
      {pending && <SectionLoadingState label="Đang cập nhật danh sách…" />}
    </>
  )
}

describe('continuous page loading', () => {
  it('preserves the same spinner across lazy route, session, and page data loading', async () => {
    let resolveRoute!: (value: { Component: typeof SessionPending }) => void
    const route = new Promise<{ Component: typeof SessionPending }>((resolve) => {
      resolveRoute = resolve
    })
    const router = createMemoryRouter([
      { path: '/', HydrateFallback: FullPageLoadingState, lazy: () => route },
    ])
    const { container, rerender } = render(app(<RouterProvider router={router} />))
    const spinner = container.querySelector('.loading-dots')
    expect(spinner).not.toBeNull()
    expect(container.querySelectorAll('.page-loading-overlay')).toHaveLength(1)

    await act(async () => resolveRoute({ Component: SessionPending }))
    expect(container.querySelector('.loading-dots')).toBe(spinner)
    rerender(app(<DataPending />))
    expect(container.querySelector('.loading-dots')).toBe(spinner)
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
    expect(container.querySelector('.app-content')).toHaveAttribute('inert')

    rerender(app(<h1>Lịch sân đã sẵn sàng</h1>))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    expect(container.querySelector('.app-content')).not.toHaveAttribute('inert')
    expect(screen.getByRole('heading', { name: 'Lịch sân đã sẵn sàng' })).toBeInTheDocument()
    router.dispose()
  })

  it('keeps a single spinner until the last pending page section finishes', () => {
    const { container, rerender } = render(
      app(
        <>
          <SessionPending />
          <DataPending />
        </>,
      ),
    )
    const spinner = container.querySelector('.loading-dots')
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
    rerender(app(<DataPending />))
    expect(container.querySelector('.loading-dots')).toBe(spinner)
    rerender(app(<ErrorState error={new Error('Không tải được lịch')} />))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được dữ liệu')
  })

  it('keeps section loading local without covering the page', () => {
    const { container } = render(app(<SectionLoadingState label="Đang tải một ảnh…" />))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    expect(screen.getByRole('status', { name: 'Đang tải một ảnh…' })).toBeInTheDocument()
    expect(container.querySelector('.app-content')).not.toHaveAttribute('inert')
  })

  it('covers only the initial query load and leaves later filtering local', () => {
    const { container, rerender } = render(app(<QueryPage pending />))
    expect(container.querySelectorAll('.page-loading-overlay')).toHaveLength(1)
    rerender(app(<QueryPage pending={false} />))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    rerender(app(<QueryPage pending />))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    expect(container.querySelector('.app-content')).not.toHaveAttribute('inert')
    expect(screen.getByRole('heading', { name: 'Danh sách sân' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Đang cập nhật danh sách…' })).toBeInTheDocument()
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(0)
  })

  it('keeps a query enabled after an invalid filter local to the already visible page', () => {
    const { container, rerender } = render(app(<QueryPage pending={false} />))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    rerender(app(<QueryPage pending />))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    expect(container.querySelector('.app-content')).not.toHaveAttribute('inert')
    expect(screen.getByRole('status', { name: 'Đang cập nhật danh sách…' })).toBeInTheDocument()
  })

  it('uses the shared page loader by default', () => {
    const { container, rerender } = render(app(<LoadingState label="Đang tải trang…" />))
    expect(container.querySelectorAll('.page-loading-overlay')).toHaveLength(1)
    expect(container.querySelectorAll('.loading-dots')).toHaveLength(1)
    expect(container.querySelector('.app-content')).toHaveAttribute('aria-hidden', 'true')
    rerender(app(<h1>Trang đã sẵn sàng</h1>))
    expect(container.querySelector('.page-loading-overlay')).toBeNull()
    expect(container.querySelector('.app-content')).not.toHaveAttribute('aria-hidden')
  })
})
