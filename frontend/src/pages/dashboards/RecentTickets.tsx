import { Link } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/States';
import type { TicketListItem } from '../../types/ticket';
import { formatRelative } from '../../utils/format';

export function RecentTickets({ tickets, emptyText }: { tickets: TicketListItem[]; emptyText: string }) {
  if (tickets.length === 0) return <EmptyState title={emptyText} />;
  return (
    <ul className="divide-y divide-slate-100">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link to={`/tickets/${ticket.id}`} className="flex flex-col gap-1 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{ticket.ticket_number}</p>
              <p className="truncate text-sm font-medium text-slate-900">{ticket.title}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <PriorityBadge priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
              <span className="hidden text-xs text-slate-500 sm:inline">{formatRelative(ticket.updated_at)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
