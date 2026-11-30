import { useCallback, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { commentsApi } from '../api/comments';
import { ticketsApi } from '../api/tickets';
import { CommentsSection } from '../components/tickets/CommentsSection';
import { HistoryTimeline } from '../components/tickets/HistoryTimeline';
import { TicketActions } from '../components/tickets/TicketActions';
import { PriorityBadge, StatusBadge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { PageLoader } from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/States';
import { CATEGORY_LABELS } from '../constants/tickets';
import { useFetch } from '../hooks/useFetch';
import type { Ticket } from '../types/ticket';
import { formatDateTime } from '../utils/format';
import NotFoundPage from './NotFoundPage';
import UnauthorizedPage from './UnauthorizedPage';

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

export default function TicketDetailsPage() {
  const ticketId = Number(useParams().ticketId);
  const valid = Number.isInteger(ticketId) && ticketId > 0;
  const navigate = useNavigate();

  // Never call the API with an invalid id; the page renders "not found" instead.
  const guard = <T,>(load: () => Promise<T>) => (valid ? load() : new Promise<T>(() => {}));
  const ticketState = useFetch(() => guard(() => ticketsApi.get(ticketId)), [ticketId]);
  const comments = useFetch(() => guard(() => commentsApi.list(ticketId)), [ticketId]);
  const history = useFetch(() => guard(() => ticketsApi.history(ticketId)), [ticketId]);
  const { setData: setTicket } = ticketState;
  const { reload: reloadHistory } = history;

  const handleUpdated = useCallback(
    (updated: Ticket) => {
      setTicket(updated);
      reloadHistory();
    },
    [setTicket, reloadHistory],
  );

  if (!valid) return <NotFoundPage embedded />;
  if (ticketState.loading && !ticketState.data) return <PageLoader label="Loading ticket..." />;
  if (ticketState.error) {
    if (ticketState.error.status === 404) return <NotFoundPage embedded />;
    if (ticketState.error.status === 403) return <UnauthorizedPage embedded />;
    return <ErrorState message={ticketState.error.message} onRetry={ticketState.reload} />;
  }
  const ticket = ticketState.data;
  if (!ticket) return null;

  return (
    <div className="space-y-6">
      <div>
        <button type="button" onClick={() => navigate(-1)} className="text-sm text-blue-700 hover:underline">
          ← Back
        </button>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-500">{ticket.ticket_number}</p>
            <h1 className="break-words text-xl font-semibold text-slate-900 sm:text-2xl">{ticket.title}</h1>
          </div>
          <div className="flex shrink-0 gap-2">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Details">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Detail label="Ticket ID">{ticket.ticket_number}</Detail>
              <Detail label="Category">{CATEGORY_LABELS[ticket.category]}</Detail>
              <Detail label="Priority"><PriorityBadge priority={ticket.priority} /></Detail>
              <Detail label="Status"><StatusBadge status={ticket.status} /></Detail>
              <Detail label="Created by">
                {ticket.creator.full_name}
                {ticket.creator.department && <span className="block text-xs text-slate-500">{ticket.creator.department}</span>}
              </Detail>
              <Detail label="Assigned to">
                {ticket.assignee ? (
                  <>
                    {ticket.assignee.full_name}
                    <span className="block text-xs text-slate-500">{ticket.assignee.email}</span>
                  </>
                ) : (
                  <span className="text-slate-500">Not yet assigned</span>
                )}
              </Detail>
              <Detail label="Created">{formatDateTime(ticket.created_at)}</Detail>
              <Detail label="Last updated">{formatDateTime(ticket.updated_at)}</Detail>
              {ticket.resolved_at && <Detail label="Resolved">{formatDateTime(ticket.resolved_at)}</Detail>}
              {ticket.closed_at && <Detail label="Closed">{formatDateTime(ticket.closed_at)}</Detail>}
            </dl>
            <div className="mt-6 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">Description</h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{ticket.description}</p>
            </div>
          </Card>

          <Card title="Resolution">
            {ticket.resolution_notes ? (
              <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{ticket.resolution_notes}</p>
            ) : (
              <p className="text-sm text-slate-500">No resolution notes have been added yet.</p>
            )}
          </Card>

          {comments.error ? (
            <ErrorState message={comments.error.message} onRetry={comments.reload} />
          ) : comments.data ? (
            <CommentsSection
              ticketId={ticket.id}
              comments={comments.data}
              canComment={ticket.status !== 'closed'}
              onAdded={(comment) => {
                comments.setData((current) => [...(current ?? []), comment]);
              }}
            />
          ) : (
            <PageLoader label="Loading comments..." />
          )}
        </div>

        <div className="space-y-6">
          <TicketActions key={`${ticket.id}-${ticket.updated_at}`} ticket={ticket} onUpdated={handleUpdated} />
          {history.error ? (
            <ErrorState message={history.error.message} onRetry={history.reload} />
          ) : history.data ? (
            <HistoryTimeline history={history.data} />
          ) : (
            <PageLoader label="Loading history..." />
          )}
        </div>
      </div>
    </div>
  );
}
