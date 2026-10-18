import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { session } from '@/shared/auth/session'
import { ProtectedRoute } from './protected-route'

function renderRoute(roles?: string[]) {
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/login" element={<h1>Login destination</h1>} />
        <Route path="/403" element={<h1>Forbidden destination</h1>} />
        <Route element={<ProtectedRoute roles={roles} />}>
          <Route path="/protected" element={<h1>Protected content</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  session.clear()
})

describe('role protected routes', () => {
  it('redirects anonymous users to login', async () => {
    renderRoute()
    expect(await screen.findByText('Login destination')).toBeInTheDocument()
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })
  it('redirects CUSTOMER away from provider pages', async () => {
    session.apply({
      accessToken: 'a',
      refreshToken: 'r',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'u',
        email: 'test@example.com',
        fullName: 'Test',
        phone: null,
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        permissions: [],
      },
    })
    renderRoute(['PROVIDER'])
    expect(await screen.findByText('Forbidden destination')).toBeInTheDocument()
  })
  it('allows a PROVIDER', async () => {
    session.apply({
      accessToken: 'a',
      refreshToken: 'r',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'u',
        email: 'test@example.com',
        fullName: 'Test',
        phone: null,
        status: 'ACTIVE',
        roles: ['PROVIDER'],
        permissions: [],
      },
    })
    renderRoute(['PROVIDER'])
    expect(await screen.findByText('Protected content')).toBeInTheDocument()
  })
})
