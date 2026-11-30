import type { ApiSuccess } from '../types/api';
import type {
  Notification,
  NotificationListParams,
  NotificationPage,
} from '../types/notification';
import { apiClient, cleanParams } from './client';

export const notificationsApi = {
  async list(params: NotificationListParams = {}): Promise<NotificationPage> {
    const { data } = await apiClient.get<ApiSuccess<NotificationPage>>('/notifications', {
      params: cleanParams(params),
    });
    return data.data;
  },

  async markRead(notificationId: number): Promise<Notification> {
    const { data } = await apiClient.patch<ApiSuccess<Notification>>(
      `/notifications/${notificationId}/read`,
    );
    return data.data;
  },

  async markAllRead(): Promise<number> {
    const { data } = await apiClient.patch<ApiSuccess<{ updated: number }>>('/notifications/read-all');
    return data.data.updated;
  },
};
