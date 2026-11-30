import type { SortOrder } from './api';
import type { StaffWorkload, UserSummary } from './user';

export type TicketStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'on_hold'
  | 'resolved'
  | 'closed'
  | 'reopened';

export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export type TicketCategory =
  | 'hardware'
  | 'software'
  | 'network'
  | 'email'
  | 'account_access'
  | 'other';

export type HistoryAction =
  | 'created'
  | 'updated'
  | 'assigned'
  | 'unassigned'
  | 'status_changed'
  | 'priority_changed'
  | 'resolution_updated'
  | 'reopened'
  | 'closed';

export interface TicketListItem {
  id: number;
  ticket_number: string;
  title: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  creator: UserSummary;
  assignee: UserSummary | null;
  created_at: string;
  updated_at: string;
}

export interface Ticket extends TicketListItem {
  description: string;
  resolution_notes: string | null;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface TicketCreated {
  ticket_id: number;
  ticket_number: string;
  status: TicketStatus;
  ticket: Ticket;
}

export interface TicketCreatePayload {
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
}

export interface TicketUpdatePayload {
  title?: string;
  description?: string;
  category?: TicketCategory;
  resolution_notes?: string;
}

export interface TicketStatusPayload {
  status: TicketStatus;
  resolution_notes?: string;
}

export type TicketSortField = 'created_at' | 'updated_at' | 'priority' | 'status' | 'ticket_number';

export interface TicketListParams {
  page?: number;
  page_size?: number;
  search?: string;
  status?: TicketStatus[];
  priority?: TicketPriority[];
  category?: TicketCategory[];
  assigned_to?: number;
  unassigned?: boolean;
  created_by?: number;
  created_from?: string;
  created_to?: string;
  sort_by?: TicketSortField;
  sort_order?: SortOrder;
}

export interface Comment {
  id: number;
  ticket_id: number;
  comment: string;
  created_at: string;
  author: UserSummary;
}

export interface TicketHistory {
  id: number;
  ticket_id: number;
  action_type: HistoryAction;
  old_value: string | null;
  new_value: string | null;
  description: string;
  changed_at: string;
  actor: UserSummary | null;
}

export interface TicketSummary {
  scope: 'mine' | 'all';
  total: number;
  active: number;
  status_counts: Record<TicketStatus, number>;
  high_priority_active: number;
  unassigned: number | null;
  assigned_to_me_active: number | null;
  recent_tickets: TicketListItem[];
  workload: StaffWorkload[] | null;
}
