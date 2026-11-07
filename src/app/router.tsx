import { createBrowserRouter, Navigate } from 'react-router'
import { navigationStarted } from '@/shared/hooks/use-navigation-intent'
import { PaymentReturnRedirect } from '@/features/payments/components/payment-return-redirect'
import { AppLayout } from '@/shared/components/app-layout'
import { ProtectedRoute } from '@/features/auth/components/protected-route'
import { RouteError } from './route-error'
import { LoadingState } from '@/shared/components/page-state'

export const router = createBrowserRouter([
  {
    Component: AppLayout,
    HydrateFallback: LoadingState,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: () => import('@/pages/home-page') },
      { path: 'courts', lazy: () => import('@/features/courts/pages/courts-page') },
      { path: 'courts/:id', lazy: () => import('@/features/courts/pages/court-detail-page') },
      { path: 'login', lazy: () => import('@/features/auth/pages/login-page') },
      ...['success', 'error', 'cancel'].map((path) => ({
        path,
        Component: PaymentReturnRedirect,
      })),
      {
        Component: ProtectedRoute,
        children: [{ path: 'account', lazy: () => import('@/features/auth/pages/account-page') }],
      },
      {
        element: <ProtectedRoute roles={['CUSTOMER']} />,
        children: [
          { path: 'bookings', lazy: () => import('@/features/bookings/pages/bookings-page') },
          { path: 'payments', lazy: () => import('@/features/payments/pages/payments-page') },
        ],
      },
      {
        element: <ProtectedRoute roles={['CUSTOMER', 'PROVIDER', 'ADMIN']} />,
        children: [
          {
            path: 'payments/result',
            lazy: () => import('@/features/payments/pages/payment-result-page'),
          },
          {
            path: 'payments/:id',
            lazy: () => import('@/features/payments/pages/payment-detail-page'),
          },
          {
            path: 'bookings/:id',
            lazy: () => import('@/features/bookings/pages/booking-detail-page'),
          },
        ],
      },
      {
        element: <ProtectedRoute roles={['PROVIDER', 'ADMIN']} />,
        children: [
          { path: 'management', element: <Navigate to="/management/bookings" replace /> },
          {
            path: 'management/bookings',
            lazy: () => import('@/features/bookings/pages/managed-bookings-page'),
          },
          {
            path: 'management/payments',
            lazy: () => import('@/features/payments/pages/managed-payments-page'),
          },
        ],
      },
      {
        element: <ProtectedRoute roles={['PROVIDER']} />,
        children: [
          {
            path: 'provider/courts/:id/images',
            lazy: () => import('@/features/provider/pages/court-images-page'),
          },
          { path: 'provider', lazy: () => import('@/features/provider/pages/provider-page') },
        ],
      },
      { path: '403', lazy: () => import('@/pages/forbidden-page') },
      { path: '*', lazy: () => import('@/pages/not-found-page') },
    ],
  },
])

let navigationKey = router.state.location.key
let pendingKey: string | undefined
router.subscribe((state) => {
  const nextPending = state.navigation.location?.key
  if ((nextPending && nextPending !== pendingKey) || state.location.key !== navigationKey)
    navigationStarted()
  pendingKey = nextPending
  navigationKey = state.location.key
})
