import type { UserSummary } from './user';

export interface AdminDashboardData {
  users: {
    total: number;
    active: number;
    inactive: number;
    employees: number;
    it_staff: number;
    admins: number;
  };
  tickets: {
    total: number;
    active: number;
    open: number;
    resolved: number;
    closed: number;
    pending_assignment: number;
    status_counts: Record<string, number>;
  };
  recent_activity: ActivityItem[];
}

export interface ActivityItem {
  source: 'ticket' | 'account';
  action: string;
  description: string;
  actor_name: string | null;
  ticket_id: number | null;
  ticket_number: string | null;
  timestamp: string;
}

export interface CountItem {
  key: string;
  count: number;
}

export interface DailyCount {
  date: string;
  created: number;
  resolved: number;
}

export interface AdminStatisticsData {
  by_status: CountItem[];
  by_priority: CountItem[];
  by_category: CountItem[];
  daily: DailyCount[];
  average_resolution_hours: number | null;
  staff_performance: {
    user: UserSummary;
    active_tickets: number;
    resolved_tickets: number;
  }[];
}
