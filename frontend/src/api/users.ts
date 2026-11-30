import type { ApiSuccess, Page } from '../types/api';
import type {
  ProfileUpdatePayload,
  StaffWorkload,
  User,
  UserCreatePayload,
  UserListParams,
  UserUpdatePayload,
} from '../types/user';
import { apiClient, cleanParams } from './client';

export const usersApi = {
  async list(params: UserListParams): Promise<Page<User>> {
    const { data } = await apiClient.get<ApiSuccess<Page<User>>>('/users', {
      params: cleanParams(params),
    });
    return data.data;
  },

  async get(userId: number): Promise<User> {
    const { data } = await apiClient.get<ApiSuccess<User>>(`/users/${userId}`);
    return data.data;
  },

  async create(payload: UserCreatePayload): Promise<User> {
    const { data } = await apiClient.post<ApiSuccess<User>>('/users', payload);
    return data.data;
  },

  async update(userId: number, payload: UserUpdatePayload): Promise<User> {
    const { data } = await apiClient.put<ApiSuccess<User>>(`/users/${userId}`, payload);
    return data.data;
  },

  async setStatus(userId: number, isActive: boolean): Promise<User> {
    const { data } = await apiClient.patch<ApiSuccess<User>>(`/users/${userId}/status`, {
      is_active: isActive,
    });
    return data.data;
  },

  async updateProfile(payload: ProfileUpdatePayload): Promise<User> {
    const { data } = await apiClient.put<ApiSuccess<User>>('/users/me', payload);
    return data.data;
  },

  async itStaff(): Promise<StaffWorkload[]> {
    const { data } = await apiClient.get<ApiSuccess<StaffWorkload[]>>('/users/it-staff');
    return data.data;
  },
};
