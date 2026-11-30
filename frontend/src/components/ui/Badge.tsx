import {
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  ROLE_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
} from '../../constants/tickets';
import type { TicketPriority, TicketStatus } from '../../types/ticket';
import type { Role } from '../../types/user';

const BASE = 'inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`${BASE} ${className}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <Badge className={STATUS_STYLES[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <Badge className={PRIORITY_STYLES[priority]}>
      {priority === 'critical' && <span aria-hidden className="mr-1">!</span>}
      {PRIORITY_LABELS[priority]}
    </Badge>
  );
}

const ROLE_STYLES: Record<Role, string> = {
  employee: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  it_staff: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  admin: 'bg-violet-50 text-violet-800 ring-violet-600/20',
};

export function RoleBadge({ role }: { role: Role }) {
  return <Badge className={ROLE_STYLES[role]}>{ROLE_LABELS[role]}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <Badge
      className={
        active
          ? 'bg-emerald-50 text-emerald-800 ring-emerald-600/20'
          : 'bg-slate-100 text-slate-600 ring-slate-500/20'
      }
    >
      {active ? 'Active' : 'Inactive'}
    </Badge>
  );
}
