import type { TicketHistory } from '../../types/ticket';
import { formatDateTime } from '../../utils/format';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/States';

const DOT: Record<string, string> = {
  created: 'bg-blue-700',
  assigned: 'bg-indigo-600',
  unassigned: 'bg-slate-400',
  status_changed: 'bg-amber-500',
  priority_changed: 'bg-orange-500',
  resolution_updated: 'bg-emerald-600',
  reopened: 'bg-rose-600',
  closed: 'bg-slate-600',
  updated: 'bg-slate-400',
};

export function HistoryTimeline({ history }: { history: TicketHistory[] }) {
  return (
    <Card title="Ticket history">
      {history.length === 0 ? (
        <EmptyState title="No history recorded" />
      ) : (
        <ol className="relative space-y-4 border-l border-slate-200 pl-5">
          {history.map((entry) => (
            <li key={entry.id} className="relative">
              <span
                className={`absolute -left-[26px] top-1 h-3 w-3 rounded-full ring-4 ring-white ${DOT[entry.action_type] ?? 'bg-slate-400'}`}
                aria-hidden
              />
              <p className="text-sm text-slate-800">{entry.description}</p>
              <time className="text-xs text-slate-500" dateTime={entry.changed_at}>
                {formatDateTime(entry.changed_at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
