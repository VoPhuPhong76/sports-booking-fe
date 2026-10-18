import { createBrowserRouter } from 'react-router'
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
      {
        Component: ProtectedRoute,
        children: [{ path: 'account', lazy: () => import('@/features/auth/pages/account-page') }],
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
