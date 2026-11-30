import { Link } from 'react-router-dom';
import { CATEGORY_LABELS } from '../../constants/tickets';
import type { TicketListItem } from '../../types/ticket';
import { formatDate } from '../../utils/format';
import { PriorityBadge, StatusBadge } from '../ui/Badge';

interface TicketTableProps {
  tickets: TicketListItem[];
  showCreator?: boolean;
}

/** Table on desktop, stacked cards on small screens. */
export function TicketTable({ tickets, showCreator = true }: TicketTableProps) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-3">Ticket</th>
              <th scope="col" className="px-4 py-3">Category</th>
              <th scope="col" className="px-4 py-3">Priority</th>
              <th scope="col" className="px-4 py-3">Status</th>
              {showCreator && <th scope="col" className="px-4 py-3">Raised by</th>}
              <th scope="col" className="px-4 py-3">Assigned to</th>
              <th scope="col" className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {tickets.map((ticket) => (
              <tr key={ticket.id} className="hover:bg-slate-50">
                <td className="max-w-xs px-4 py-3">
                  <Link to={`/tickets/${ticket.id}`} className="font-medium text-blue-700 hover:underline">
                    {ticket.ticket_number}
                  </Link>
                  <p className="truncate text-slate-700" title={ticket.title}>
                    {ticket.title}
                  </p>
                </td>
                <td className="px-4 py-3 text-slate-700">{CATEGORY_LABELS[ticket.category]}</td>
                <td className="px-4 py-3"><PriorityBadge priority={ticket.priority} /></td>
                <td className="px-4 py-3"><StatusBadge status={ticket.status} /></td>
                {showCreator && <td className="px-4 py-3 text-slate-700">{ticket.creator.full_name}</td>}
                <td className="px-4 py-3 text-slate-700">
                  {ticket.assignee?.full_name ?? <span className="text-slate-400">Unassigned</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(ticket.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-slate-100 md:hidden">
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link to={`/tickets/${ticket.id}`} className="block px-4 py-3 hover:bg-slate-50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-blue-700">{ticket.ticket_number}</span>
                <StatusBadge status={ticket.status} />
              </div>
              <p className="mt-1 text-sm text-slate-900">{ticket.title}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <PriorityBadge priority={ticket.priority} />
                <span>{CATEGORY_LABELS[ticket.category]}</span>
                <span aria-hidden>·</span>
                <span>{ticket.assignee?.full_name ?? 'Unassigned'}</span>
                <span aria-hidden>·</span>
                <span>{formatDate(ticket.created_at)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
