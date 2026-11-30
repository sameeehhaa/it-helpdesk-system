import type { TicketCategory, TicketPriority, TicketStatus } from '../types/ticket';
import type { Role } from '../types/user';

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  on_hold: 'On Hold',
  resolved: 'Resolved',
  closed: 'Closed',
  reopened: 'Reopened',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  hardware: 'Hardware',
  software: 'Software',
  network: 'Network',
  email: 'Email',
  account_access: 'Account and Access',
  other: 'Other',
};

export const ROLE_LABELS: Record<Role, string> = {
  employee: 'Employee',
  it_staff: 'IT Support Staff',
  admin: 'Administrator',
};

export const STATUSES = Object.keys(STATUS_LABELS) as TicketStatus[];
export const PRIORITIES = Object.keys(PRIORITY_LABELS) as TicketPriority[];
export const CATEGORIES = Object.keys(CATEGORY_LABELS) as TicketCategory[];
export const ROLES = Object.keys(ROLE_LABELS) as Role[];

/** Badge colours; text and an explicit label always accompany the colour. */
export const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  assigned: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20',
  in_progress: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  on_hold: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  resolved: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  closed: 'bg-slate-200 text-slate-700 ring-slate-500/20',
  reopened: 'bg-rose-50 text-rose-800 ring-rose-600/20',
};

export const PRIORITY_STYLES: Record<TicketPriority, string> = {
  low: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  medium: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  high: 'bg-orange-50 text-orange-800 ring-orange-600/20',
  critical: 'bg-red-50 text-red-800 ring-red-600/30',
};

export const ACTIVE_STATUSES: TicketStatus[] = ['open', 'assigned', 'in_progress', 'on_hold', 'reopened'];

/**
 * Mirrors the backend's STATUS_TRANSITIONS (app/core/permissions.py) so the UI
 * only offers valid moves. The backend still enforces every rule.
 */
export const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  open: ['closed'],
  assigned: ['in_progress', 'on_hold', 'resolved', 'closed'],
  in_progress: ['on_hold', 'resolved'],
  on_hold: ['in_progress', 'resolved'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['in_progress', 'on_hold', 'resolved', 'closed'],
};

const REQUIRES_ASSIGNEE: TicketStatus[] = ['in_progress', 'on_hold', 'resolved'];

const CREATOR_TRANSITIONS: [TicketStatus, TicketStatus][] = [
  ['open', 'closed'],
  ['resolved', 'closed'],
  ['resolved', 'reopened'],
  ['closed', 'reopened'],
];

export function allowedTransitions(
  status: TicketStatus,
  options: { isStaff: boolean; isCreator: boolean; hasAssignee: boolean },
): TicketStatus[] {
  return STATUS_TRANSITIONS[status].filter((target) => {
    if (REQUIRES_ASSIGNEE.includes(target) && !options.hasAssignee) return false;
    if (options.isStaff) return true;
    return (
      options.isCreator && CREATOR_TRANSITIONS.some(([from, to]) => from === status && to === target)
    );
  });
}
