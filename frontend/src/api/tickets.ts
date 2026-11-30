import type { ApiSuccess, Page } from '../types/api';
import type {
  Ticket,
  TicketCreated,
  TicketCreatePayload,
  TicketHistory,
  TicketListItem,
  TicketListParams,
  TicketPriority,
  TicketStatusPayload,
  TicketSummary,
  TicketUpdatePayload,
} from '../types/ticket';
import { apiClient, cleanParams } from './client';

export const ticketsApi = {
  async create(payload: TicketCreatePayload): Promise<TicketCreated> {
    const { data } = await apiClient.post<ApiSuccess<TicketCreated>>('/tickets', payload);
    return data.data;
  },

  /** All tickets the user may see (staff: everything, employees: their own). */
  async list(params: TicketListParams): Promise<Page<TicketListItem>> {
    const { data } = await apiClient.get<ApiSuccess<Page<TicketListItem>>>('/tickets', {
      params: cleanParams(params),
    });
    return data.data;
  },

  async myTickets(params: TicketListParams): Promise<Page<TicketListItem>> {
    const { data } = await apiClient.get<ApiSuccess<Page<TicketListItem>>>('/tickets/my-tickets', {
      params: cleanParams(params),
    });
    return data.data;
  },

  async summary(): Promise<TicketSummary> {
    const { data } = await apiClient.get<ApiSuccess<TicketSummary>>('/tickets/summary');
    return data.data;
  },

  async get(ticketId: number): Promise<Ticket> {
    const { data } = await apiClient.get<ApiSuccess<Ticket>>(`/tickets/${ticketId}`);
    return data.data;
  },

  async update(ticketId: number, payload: TicketUpdatePayload): Promise<Ticket> {
    const { data } = await apiClient.put<ApiSuccess<Ticket>>(`/tickets/${ticketId}`, payload);
    return data.data;
  },

  async remove(ticketId: number): Promise<void> {
    await apiClient.delete(`/tickets/${ticketId}`);
  },

  async changeStatus(ticketId: number, payload: TicketStatusPayload): Promise<Ticket> {
    const { data } = await apiClient.patch<ApiSuccess<Ticket>>(`/tickets/${ticketId}/status`, payload);
    return data.data;
  },

  async changePriority(ticketId: number, priority: TicketPriority): Promise<Ticket> {
    const { data } = await apiClient.patch<ApiSuccess<Ticket>>(`/tickets/${ticketId}/priority`, {
      priority,
    });
    return data.data;
  },

  async assign(ticketId: number, assigneeId: number): Promise<Ticket> {
    const { data } = await apiClient.post<ApiSuccess<Ticket>>(`/tickets/${ticketId}/assign`, {
      assignee_id: assigneeId,
    });
    return data.data;
  },

  async unassign(ticketId: number): Promise<Ticket> {
    const { data } = await apiClient.patch<ApiSuccess<Ticket>>(`/tickets/${ticketId}/unassign`);
    return data.data;
  },

  async history(ticketId: number): Promise<TicketHistory[]> {
    const { data } = await apiClient.get<ApiSuccess<TicketHistory[]>>(`/tickets/${ticketId}/history`);
    return data.data;
  },
};
