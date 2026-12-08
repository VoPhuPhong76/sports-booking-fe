import { createBrowserRouter, Navigate } from 'react-router'
import { navigationStarted } from '@/shared/hooks/use-navigation-intent'
import { PaymentReturnRedirect } from '@/features/payments/components/payment-return-redirect'
import { AppLayout } from '@/shared/components/app-layout'
import { ProtectedRoute } from '@/features/auth/components/protected-route'
import { RouteError } from './route-error'
import { FullPageLoadingState } from '@/shared/components/page-state'

export const router = createBrowserRouter([
  {
    path: 'admin/forgot-password',
    lazy: async () => ({
      Component: (await import('@/features/identity/pages/public-pages')).ForgotPasswordPage,
    }),
    HydrateFallback: FullPageLoadingState,
    ErrorBoundary: RouteError,
  },
  {
    path: 'admin/reset-password',
    lazy: async () => ({
      Component: (await import('@/features/identity/pages/public-pages')).ResetPasswordPage,
    }),
    HydrateFallback: FullPageLoadingState,
    ErrorBoundary: RouteError,
  },
  {
    path: 'admin/login',
    lazy: () => import('@/features/auth/pages/login-page'),
    HydrateFallback: FullPageLoadingState,
    ErrorBoundary: RouteError,
  },
  {
    Component: AppLayout,
    HydrateFallback: FullPageLoadingState,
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
        path: 'register',
        lazy: async () => ({
          Component: (await import('@/features/identity/pages/public-pages')).RegisterPage,
        }),
      },
      {
        path: 'verify-email',
        lazy: async () => ({
          Component: (await import('@/features/identity/pages/public-pages')).VerifyEmailPage,
        }),
      },
      {
        path: 'resend-verification',
        lazy: async () => ({
          Component: (await import('@/features/identity/pages/public-pages'))
            .ResendVerificationPage,
        }),
      },
      {
        path: 'forgot-password',
        lazy: async () => ({
          Component: (await import('@/features/identity/pages/public-pages')).ForgotPasswordPage,
        }),
      },
      {
        path: 'reset-password',
        lazy: async () => ({
          Component: (await import('@/features/identity/pages/public-pages')).ResetPasswordPage,
        }),
      },
      {
        Component: ProtectedRoute,
        children: [
          { path: 'account', lazy: () => import('@/features/auth/pages/account-page') },
          {
            path: 'notifications',
            element: <Navigate to="/" replace />,
          },
          {
            path: 'account/security',
            lazy: () => import('@/features/identity/pages/security-page'),
          },
        ],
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
          { path: 'management', element: <Navigate to="/provider/bookings" replace /> },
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
      { path: '403', lazy: () => import('@/pages/forbidden-page') },
      { path: '*', lazy: () => import('@/pages/not-found-page') },
    ],
  },
  {
    HydrateFallback: FullPageLoadingState,
    ErrorBoundary: RouteError,
    element: <ProtectedRoute roles={['PROVIDER']} />,
    children: [
      {
        path: 'provider',
        lazy: () => import('@/features/provider/components/provider-layout'),
        children: [
          { index: true, lazy: () => import('@/features/provider/pages/provider-dashboard-page') },
          {
            path: 'courts',
            lazy: () => import('@/features/provider/pages/provider-courts-page'),
          },
          {
            path: 'courts/new',
            lazy: () => import('@/features/provider/pages/create-court-page'),
          },
          {
            path: 'courts/:id/edit',
            lazy: () => import('@/features/provider/pages/edit-court-page'),
          },
          {
            path: 'courts/:id/images',
            lazy: () => import('@/features/provider/pages/court-images-page'),
          },
          {
            path: 'courts/:id/schedule',
            lazy: () => import('@/features/provider/pages/court-schedule-config-page'),
          },
          {
            path: 'schedule',
            lazy: () => import('@/features/provider/pages/provider-schedule-page'),
          },
          {
            path: 'reviews',
            lazy: () => import('@/features/provider/pages/provider-reviews-page'),
          },
          {
            path: 'bookings',
            lazy: () => import('@/features/bookings/pages/managed-bookings-page'),
          },
          {
            path: 'bookings/:id',
            lazy: () => import('@/features/bookings/pages/booking-detail-page'),
          },
          {
            path: 'payments',
            lazy: () => import('@/features/payments/pages/managed-payments-page'),
          },
          {
            path: 'payments/:id',
            lazy: () => import('@/features/payments/pages/payment-detail-page'),
          },
          { path: 'account', lazy: () => import('@/features/auth/pages/account-page') },
          {
            path: 'account/security',
            lazy: () => import('@/features/identity/pages/security-page'),
          },
          { path: 'notifications', element: <Navigate to="/provider" replace /> },
          { path: '*', lazy: () => import('@/pages/not-found-page') },
        ],
      },
    ],
  },
  {
    HydrateFallback: FullPageLoadingState,
    ErrorBoundary: RouteError,
    element: <ProtectedRoute adminWorkspace />,
    children: [
      {
        path: 'admin',
        lazy: () => import('@/features/identity/components/admin-layout'),
        children: [
          { index: true, lazy: () => import('@/features/identity/pages/admin-home-page') },
          {
            element: <ProtectedRoute roles={['ADMIN']} />,
            children: [
              {
                path: 'recommendations',
                lazy: () => import('@/features/recommendations/recommendation-settings-page'),
              },
              { path: 'sports', lazy: () => import('@/features/sports/sports-page') },
              { path: 'reviews', lazy: () => import('@/features/identity/pages/reviews-page') },
              { path: 'refunds', lazy: () => import('@/features/payments/pages/refunds-page') },
              {
                path: 'refunds/:id',
                lazy: () => import('@/features/payments/pages/refund-detail-page'),
              },
              {
                path: 'bookings',
                lazy: () => import('@/features/bookings/pages/managed-bookings-page'),
              },
              {
                path: 'bookings/:id',
                lazy: () => import('@/features/bookings/pages/booking-detail-page'),
              },
              {
                path: 'payments',
                lazy: () => import('@/features/payments/pages/managed-payments-page'),
              },
              {
                path: 'payments/:id',
                lazy: () => import('@/features/payments/pages/payment-detail-page'),
              },
            ],
          },
          {
            element: <ProtectedRoute permissions={['USER_READ_SELF']} />,
            children: [
              { path: 'account', lazy: () => import('@/features/auth/pages/account-page') },
            ],
          },
          {
            path: 'account/security',
            lazy: () => import('@/features/identity/pages/security-page'),
          },
          {
            path: 'notifications',
            element: <Navigate to="/admin" replace />,
          },
          { path: '403', lazy: () => import('@/pages/forbidden-page') },
          {
            element: <ProtectedRoute permissions={['USER_READ']} />,
            children: [
              { path: 'users', lazy: () => import('@/features/identity/pages/users-page') },
              {
                path: 'users/:id',
                lazy: () => import('@/features/identity/pages/user-detail-page'),
              },
            ],
          },
          {
            element: <ProtectedRoute permissions={['USER_CREATE']} />,
            children: [
              {
                path: 'users/new',
                lazy: () => import('@/features/identity/pages/create-user-page'),
              },
            ],
          },
          {
            element: <ProtectedRoute permissions={['ROLE_READ']} />,
            children: [
              { path: 'roles', lazy: () => import('@/features/identity/pages/roles-page') },
              {
                path: 'roles/:code',
                lazy: () => import('@/features/identity/pages/role-detail-page'),
              },
              {
                path: 'permissions',
                lazy: () => import('@/features/identity/pages/permissions-page'),
              },
            ],
          },
          { path: '*', lazy: () => import('@/pages/not-found-page') },
        ],
      },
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
