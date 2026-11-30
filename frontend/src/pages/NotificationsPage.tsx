import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/errors';
import { notificationsApi } from '../api/notifications';
import { Button } from '../components/ui/Button';
import { Card, PageHeader } from '../components/ui/Card';
import { Pagination } from '../components/ui/Pagination';
import { PageLoader } from '../components/ui/Spinner';
import { EmptyState, ErrorState } from '../components/ui/States';
import { useFetch } from '../hooks/useFetch';
import { useNotifications } from '../hooks/useNotifications';
import { useToast } from '../hooks/useToast';
import type { Notification } from '../types/notification';
import { formatDateTime, formatRelative } from '../utils/format';

const PAGE_SIZE = 15;

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { setUnreadCount } = useNotifications();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const { data, error, loading, reload, setData } = useFetch(async () => {
    const result = await notificationsApi.list({ page, page_size: PAGE_SIZE, unread_only: unreadOnly });
    setUnreadCount(result.unread_count);
    return result;
  }, [page, unreadOnly]);

  const open = async (notification: Notification) => {
    if (!notification.is_read) {
      try {
        await notificationsApi.markRead(notification.id);
        setData((current) =>
          current
            ? {
                ...current,
                unread_count: Math.max(0, current.unread_count - 1),
                items: current.items.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)),
              }
            : current!,
        );
        setUnreadCount(Math.max(0, (data?.unread_count ?? 1) - 1));
      } catch (err) {
        showToast('error', getErrorMessage(err));
      }
    }
    if (notification.ticket_id) navigate(`/tickets/${notification.ticket_id}`);
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      const updated = await notificationsApi.markAllRead();
      showToast('success', updated ? `Marked ${updated} notification${updated === 1 ? '' : 's'} as read` : 'Everything is already read');
      setUnreadCount(0);
      reload();
    } catch (err) {
      showToast('error', getErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about tickets you raised or are working on."
        actions={
          <Button variant="secondary" onClick={markAll} loading={markingAll} disabled={!data?.unread_count}>
            Mark all as read
          </Button>
        }
      />
      <Card bodyClassName="">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <input
            id="unread-only"
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-blue-700"
            checked={unreadOnly}
            onChange={(event) => {
              setPage(1);
              setUnreadOnly(event.target.checked);
            }}
          />
          <label htmlFor="unread-only" className="text-sm text-slate-700">Show unread only</label>
          {data && <span className="ml-auto text-sm text-slate-500">{data.unread_count} unread</span>}
        </div>
        {loading && !data ? (
          <PageLoader label="Loading notifications..." />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : data && data.items.length === 0 ? (
          <EmptyState title={unreadOnly ? 'No unread notifications' : 'No notifications yet'} description="You'll be notified when tickets you're involved in change." />
        ) : data ? (
          <>
            <ul className="divide-y divide-slate-100">
              {data.items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => open(n)}
                    className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.is_read ? '' : 'bg-blue-50/50'}`}
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-transparent' : 'bg-blue-700'}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.is_read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                        {n.title}
                        {!n.is_read && <span className="sr-only"> (unread)</span>}
                      </span>
                      <span className="block break-words text-sm text-slate-600">{n.message}</span>
                      <time className="mt-0.5 block text-xs text-slate-500" dateTime={n.created_at} title={formatDateTime(n.created_at)}>
                        {formatRelative(n.created_at)}
                      </time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.total_pages} total={data.total} pageSize={data.page_size} onPageChange={setPage} />
          </>
        ) : null}
      </Card>
    </>
  );
}
