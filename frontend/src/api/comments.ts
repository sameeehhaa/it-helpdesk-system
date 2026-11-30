import type { ApiSuccess } from '../types/api';
import type { Comment } from '../types/ticket';
import { apiClient } from './client';

export const commentsApi = {
  async list(ticketId: number): Promise<Comment[]> {
    const { data } = await apiClient.get<ApiSuccess<Comment[]>>(`/tickets/${ticketId}/comments`);
    return data.data;
  },

  async add(ticketId: number, comment: string): Promise<Comment> {
    const { data } = await apiClient.post<ApiSuccess<Comment>>(`/tickets/${ticketId}/comments`, {
      comment,
    });
    return data.data;
  },
};
