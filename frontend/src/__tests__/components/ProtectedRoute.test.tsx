import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ProtectedRoute } from '../../components/auth/ProtectedRoute'
import { apiUrl } from '../msw/handlers'
import { server } from '../msw/server'
import { renderWithProviders, seedTokens } from '../test-utils'

const routes = { '/login': <p>Login page</p> }

describe('ProtectedRoute', () => {
  it('redirects to /login when there is no token', async () => {
    renderWithProviders(
      <ProtectedRoute>
        <p>Secret dashboard</p>
      </ProtectedRoute>,
      { route: '/dashboard', path: '/dashboard', routes },
    )
    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/login')
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument()
  })

  it('renders children once the stored session is restored', async () => {
    seedTokens()
    renderWithProviders(
      <ProtectedRoute>
        <p>Secret dashboard</p>
      </ProtectedRoute>,
      { route: '/dashboard', path: '/dashboard', routes },
    )
    expect(screen.getByRole('status', { name: 'Loading your session' })).toBeInTheDocument()
    expect(await screen.findByText('Secret dashboard')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard')
  })

  it('redirects to /login and clears tokens when the session is invalid', async () => {
    seedTokens()
    server.use(
      http.get(apiUrl('/auth/me'), () => HttpResponse.json({ detail: 'expired' }, { status: 401 })),
      http.post(apiUrl('/auth/refresh'), () => HttpResponse.json({ detail: 'revoked' }, { status: 401 })),
    )
    renderWithProviders(
      <ProtectedRoute>
        <p>Secret dashboard</p>
      </ProtectedRoute>,
      { route: '/dashboard', path: '/dashboard', routes },
    )
    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(localStorage.getItem('access_token')).toBeNull()
    expect(localStorage.getItem('refresh_token')).toBeNull()
  })
})
