import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import api, { AUTH_LOGOUT_EVENT, getErrorMessage, tokenStorage } from '../../services/api'
import { apiUrl } from '../msw/handlers'
import { server } from '../msw/server'
import { seedTokens } from '../test-utils'

/** `/protected` accepts only the refreshed access token. */
function protectedHandler(seen: string[]) {
  return http.get(apiUrl('/protected'), ({ request }) => {
    const auth = request.headers.get('authorization') ?? ''
    seen.push(auth)
    if (auth !== 'Bearer access-2') {
      return HttpResponse.json({ detail: 'expired' }, { status: 401 })
    }
    return HttpResponse.json({ ok: true })
  })
}

describe('api interceptors', () => {
  let refreshCalls: { refresh_token: string }[]
  let logoutListener: Mock<(event: Event) => void>

  beforeEach(() => {
    refreshCalls = []
    logoutListener = vi.fn<(event: Event) => void>()
    window.addEventListener(AUTH_LOGOUT_EVENT, logoutListener)
    seedTokens('access-1', 'refresh-1')
    server.use(
      http.post(apiUrl('/auth/refresh'), async ({ request }) => {
        refreshCalls.push((await request.json()) as { refresh_token: string })
        await new Promise((resolve) => setTimeout(resolve, 20))
        return HttpResponse.json({ access_token: 'access-2', refresh_token: 'refresh-2', token_type: 'bearer' })
      }),
    )
  })

  afterEach(() => {
    window.removeEventListener(AUTH_LOGOUT_EVENT, logoutListener)
  })

  it('sends the stored access token', async () => {
    let auth: string | null = null
    server.use(
      http.get(apiUrl('/whoami'), ({ request }) => {
        auth = request.headers.get('authorization')
        return HttpResponse.json({})
      }),
    )
    await api.get('/whoami')
    expect(auth).toBe('Bearer access-1')
  })

  it('refreshes once on 401 and retries the request', async () => {
    const seen: string[] = []
    server.use(protectedHandler(seen))
    const response = await api.get('/protected')
    expect(response.data).toEqual({ ok: true })
    expect(refreshCalls).toEqual([{ refresh_token: 'refresh-1' }])
    expect(seen).toEqual(['Bearer access-1', 'Bearer access-2'])
    expect(tokenStorage.getAccess()).toBe('access-2')
    expect(tokenStorage.getRefresh()).toBe('refresh-2')
    expect(logoutListener).not.toHaveBeenCalled()
  })

  it('shares a single refresh between parallel 401s', async () => {
    const seen: string[] = []
    server.use(protectedHandler(seen))
    const results = await Promise.all([api.get('/protected'), api.get('/protected'), api.get('/protected')])
    expect(results.map((r) => r.data)).toEqual([{ ok: true }, { ok: true }, { ok: true }])
    expect(refreshCalls).toHaveLength(1)
    expect(seen.filter((h) => h === 'Bearer access-2')).toHaveLength(3)
  })

  it('does not retry more than once', async () => {
    let calls = 0
    server.use(
      http.get(apiUrl('/always-401'), () => {
        calls += 1
        return HttpResponse.json({ detail: 'nope' }, { status: 401 })
      }),
    )
    await expect(api.get('/always-401')).rejects.toMatchObject({ response: { status: 401 } })
    expect(calls).toBe(2)
    expect(refreshCalls).toHaveLength(1)
  })

  it('logs out when the refresh fails', async () => {
    server.use(
      protectedHandler([]),
      http.post(apiUrl('/auth/refresh'), () => HttpResponse.json({ detail: 'revoked' }, { status: 401 })),
    )
    await expect(api.get('/protected')).rejects.toBeTruthy()
    expect(logoutListener).toHaveBeenCalledTimes(1)
    expect(tokenStorage.getAccess()).toBeNull()
    expect(tokenStorage.getRefresh()).toBeNull()
  })

  it('logs out without calling the API when there is no refresh token', async () => {
    localStorage.removeItem('refresh_token')
    server.use(protectedHandler([]))
    await expect(api.get('/protected')).rejects.toThrow('No refresh token available')
    expect(refreshCalls).toHaveLength(0)
    expect(logoutListener).toHaveBeenCalledTimes(1)
  })

  it('does not refresh for login 401s or other errors', async () => {
    server.use(
      http.post(apiUrl('/auth/login'), () => HttpResponse.json({ detail: 'bad creds' }, { status: 401 })),
      http.get(apiUrl('/forbidden'), () => HttpResponse.json({ detail: 'no' }, { status: 403 })),
    )
    await expect(api.post('/auth/login', 'x')).rejects.toMatchObject({ response: { status: 401 } })
    await expect(api.get('/forbidden')).rejects.toMatchObject({ response: { status: 403 } })
    expect(refreshCalls).toHaveLength(0)
    expect(logoutListener).not.toHaveBeenCalled()
  })
})

describe('getErrorMessage', () => {
  it('reads string and validation-list details', async () => {
    server.use(
      http.get(apiUrl('/conflict'), () => HttpResponse.json({ detail: 'Already exists' }, { status: 409 })),
      http.get(apiUrl('/invalid'), () =>
        HttpResponse.json({ detail: [{ msg: 'field required', loc: ['body', 'x'] }] }, { status: 422 }),
      ),
      http.get(apiUrl('/boom'), () => new HttpResponse(null, { status: 500 })),
    )
    const conflict = await api.get('/conflict').catch((e: unknown) => e)
    const invalid = await api.get('/invalid').catch((e: unknown) => e)
    const boom = await api.get('/boom').catch((e: unknown) => e)
    expect(getErrorMessage(conflict)).toBe('Already exists')
    expect(getErrorMessage(invalid)).toBe('field required')
    expect(getErrorMessage(boom)).toMatch(/500/)
  })

  it('handles plain errors and unknown values', () => {
    expect(getErrorMessage(new Error('plain'))).toBe('plain')
    expect(getErrorMessage('weird', 'Fallback')).toBe('Fallback')
  })
})
