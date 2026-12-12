import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { LocationProbe } from './LocationProbe'

export interface RenderOptions {
  /** Initial URL, e.g. `/invoices?status=paid`. */
  route?: string
  /** Route pattern the UI is mounted at (default `*`). */
  path?: string
  /** Extra routes, e.g. `{ '/dashboard': <p>Dashboard page</p> }`. */
  routes?: Record<string, ReactElement>
}

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  })
}

/**
 * Render `ui` inside QueryClientProvider (no retries) + MemoryRouter + AuthProvider.
 * The current URL is exposed in the hidden `data-testid="location"` element.
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', path = '*', routes = {} }: RenderOptions = {},
): RenderResult & { queryClient: QueryClient } {
  const queryClient = createTestQueryClient()
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <Routes>
            <Route path={path} element={ui} />
            {Object.entries(routes).map(([routePath, element]) => (
              <Route key={routePath} path={routePath} element={element} />
            ))}
          </Routes>
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}

/** Store a token pair as if the user had logged in. */
export function seedTokens(access = 'access-1', refresh = 'refresh-1'): void {
  localStorage.setItem('access_token', access)
  localStorage.setItem('refresh_token', refresh)
}
