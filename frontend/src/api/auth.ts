import type { ApiSuccess } from '../types/api';
import type { RegisterPayload, TokenData, User } from '../types/user';
import { apiClient, refreshAccessToken, tokenStore } from './client';

export const authApi = {
  async login(email: string, password: string): Promise<TokenData> {
    const { data } = await apiClient.post<ApiSuccess<TokenData>>('/auth/login', { email, password });
    tokenStore.set(data.data.access_token);
    return data.data;
  },

  async register(payload: RegisterPayload): Promise<User> {
    const { data } = await apiClient.post<ApiSuccess<User>>('/auth/register', payload);
    return data.data;
  },

  /** Restore a session from the refresh cookie (used on page load). */
  async refresh(): Promise<TokenData> {
    return refreshAccessToken();
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      tokenStore.clear();
    }
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<ApiSuccess<User>>('/auth/me');
    return data.data;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<TokenData> {
    const { data } = await apiClient.post<ApiSuccess<TokenData>>('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    });
    tokenStore.set(data.data.access_token);
    return data.data;
  },
};
