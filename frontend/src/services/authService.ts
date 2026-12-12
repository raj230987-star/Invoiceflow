import api from './api'
import type { LoginPayload, RegisterPayload, TokenPair, User, UserUpdatePayload } from '../types'

/** Payload for `PUT /auth/me` (alias of `UserUpdatePayload`). */
export type ProfileUpdatePayload = UserUpdatePayload

export const authService = {
  /** `POST /auth/login` as an OAuth2 password form (`username` = email). */
  async login({ email, password }: LoginPayload): Promise<TokenPair> {
    const form = new URLSearchParams()
    form.set('username', email.trim())
    form.set('password', password)
    const { data } = await api.post<TokenPair>('/auth/login', form, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    return data
  },

  /** `POST /auth/register` → the created user (201). */
  async register(payload: RegisterPayload): Promise<User> {
    const { data } = await api.post<User>('/auth/register', {
      email: payload.email.trim(),
      password: payload.password,
      full_name: payload.full_name.trim(),
    })
    return data
  },

  /** `POST /auth/refresh` → a new token pair (the old refresh token is revoked). */
  async refresh(refreshToken: string): Promise<TokenPair> {
    const { data } = await api.post<TokenPair>('/auth/refresh', { refresh_token: refreshToken })
    return data
  },

  /** `POST /auth/logout` → revokes the refresh token (204). */
  async logout(refreshToken: string): Promise<void> {
    await api.post('/auth/logout', { refresh_token: refreshToken })
  },

  /** `GET /auth/me` → the current user's profile. */
  async getMe(): Promise<User> {
    const { data } = await api.get<User>('/auth/me')
    return data
  },

  /** `PUT /auth/me` → the updated profile. */
  async updateMe(payload: ProfileUpdatePayload): Promise<User> {
    const { data } = await api.put<User>('/auth/me', payload)
    return data
  },
}

export default authService
