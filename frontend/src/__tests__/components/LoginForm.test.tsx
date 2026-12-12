import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { LoginForm } from '../../components/forms/LoginForm'
import { apiUrl } from '../msw/handlers'
import { server } from '../msw/server'
import { renderWithProviders } from '../test-utils'

function renderLogin() {
  return renderWithProviders(<LoginForm />, {
    route: '/login',
    path: '/login',
    routes: { '/dashboard': <p>Dashboard page</p>, '/invoices': <p>Invoices page</p> },
  })
}

describe('LoginForm', () => {
  it('validates required fields without calling the API', async () => {
    let called = false
    server.use(
      http.post(apiUrl('/auth/login'), () => {
        called = true
        return HttpResponse.json({})
      }),
    )
    const user = userEvent.setup()
    renderLogin()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')

    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('logs in, stores tokens and navigates to the dashboard', async () => {
    let form: URLSearchParams | null = null
    server.use(
      http.post(apiUrl('/auth/login'), async ({ request }) => {
        form = new URLSearchParams(await request.text())
        return HttpResponse.json({ access_token: 'acc', refresh_token: 'ref', token_type: 'bearer' })
      }),
    )
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByLabelText('Email'), '  owner@example.com ')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Dashboard page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/dashboard')
    expect(localStorage.getItem('access_token')).toBe('acc')
    expect(localStorage.getItem('refresh_token')).toBe('ref')
    expect(form).not.toBeNull()
    expect(form!.get('username')).toBe('owner@example.com')
    expect(form!.get('password')).toBe('Secret123!')
  })

  it('shows the API error and stays on the page', async () => {
    server.use(
      http.post(apiUrl('/auth/login'), () =>
        HttpResponse.json({ detail: 'Incorrect email or password', code: 'UNAUTHORIZED' }, { status: 401 }),
      ),
    )
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByLabelText('Email'), 'owner@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
    expect(screen.getByTestId('location')).toHaveTextContent('/login')
    expect(localStorage.getItem('access_token')).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled())
  })

  it('clears tokens if the profile cannot be loaded after login', async () => {
    server.use(
      http.get(apiUrl('/auth/me'), () => HttpResponse.json({ detail: 'Server exploded' }, { status: 500 })),
    )
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByLabelText('Email'), 'owner@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Server exploded')
    expect(localStorage.getItem('access_token')).toBeNull()
  })
})
