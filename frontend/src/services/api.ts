import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { ApiErrorBody, TokenPair } from '../types'

export const API_BASE_URL = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`

const ACCESS_KEY = 'access_token'
const REFRESH_KEY = 'refresh_token'

/** localStorage helpers for the JWT pair. */
export const tokenStorage = {
  getAccess(): string | null {
    return localStorage.getItem(ACCESS_KEY)
  },
  getRefresh(): string | null {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(tokens: Pick<TokenPair, 'access_token' | 'refresh_token'>): void {
    localStorage.setItem(ACCESS_KEY, tokens.access_token)
    localStorage.setItem(REFRESH_KEY, tokens.refresh_token)
  },
  clear(): void {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

/** Event fired on `window` when the session can no longer be refreshed. */
export const AUTH_LOGOUT_EVENT = 'auth:logout'

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

const AUTH_EXCLUDED_PATHS = ['/auth/login', '/auth/refresh']

function isAuthExcluded(url: string | undefined): boolean {
  if (!url) return false
  return AUTH_EXCLUDED_PATHS.some((path) => url.includes(path))
}

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = tokenStorage.getAccess()
  if (token) {
    const headers = AxiosHeaders.from(config.headers)
    headers.set('Authorization', `Bearer ${token}`)
    config.headers = headers
  }
  return config
})

/** Shared in-flight refresh so parallel 401s trigger a single refresh call. */
let refreshPromise: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  const refreshToken = tokenStorage.getRefresh()
  if (!refreshToken) {
    throw new Error('No refresh token available')
  }
  // Bare axios call: avoids this instance's interceptors (no recursion).
  const { data } = await axios.post<TokenPair>(`${API_BASE_URL}/auth/refresh`, {
    refresh_token: refreshToken,
  })
  tokenStorage.set(data)
  return data.access_token
}

function getRefreshPromise(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!(error instanceof AxiosError) || !error.config) {
      return Promise.reject(error)
    }
    const original = error.config as RetriableRequestConfig

    if (error.response?.status !== 401 || original._retry || isAuthExcluded(original.url)) {
      return Promise.reject(error)
    }

    original._retry = true
    try {
      const newAccess = await getRefreshPromise()
      const headers = AxiosHeaders.from(original.headers)
      headers.set('Authorization', `Bearer ${newAccess}`)
      original.headers = headers
      return api(original)
    } catch (refreshError: unknown) {
      tokenStorage.clear()
      window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
      return Promise.reject(refreshError)
    }
  },
)

/** Extract a human-readable message from an API error. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof AxiosError) {
    const body = error.response?.data as ApiErrorBody | undefined
    const detail = body?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail.length > 0) return detail[0].msg
    if (error.message) return error.message
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export default api
