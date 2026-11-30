import type { AdminDashboardData, AdminStatisticsData } from '../types/admin';
import type { ApiSuccess } from '../types/api';
import { apiClient } from './client';

export const adminApi = {
  async dashboard(): Promise<AdminDashboardData> {
    const { data } = await apiClient.get<ApiSuccess<AdminDashboardData>>('/admin/dashboard');
    return data.data;
  },

  async statistics(): Promise<AdminStatisticsData> {
    const { data } = await apiClient.get<ApiSuccess<AdminStatisticsData>>('/admin/statistics');
    return data.data;
  },
};
