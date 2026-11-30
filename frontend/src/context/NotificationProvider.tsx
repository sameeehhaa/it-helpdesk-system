import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { notificationsApi } from '../api/notifications';
import { NotificationContext } from './notification-context';

/** How often the unread badge is refreshed (the app polls; there are no WebSockets). */
export const NOTIFICATION_POLL_MS = 30_000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = useCallback(async () => {
    try {
      const page = await notificationsApi.list({ page_size: 1 });
      setUnreadCount(page.unread_count);
    } catch {
      // The badge is non-critical; keep the last known value on failure.
    }
  }, []);

  // The layout refreshes on every navigation (including the first render);
  // this interval keeps the badge current while the user stays on one page.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshUnread();
    }, NOTIFICATION_POLL_MS);
    return () => window.clearInterval(timer);
  }, [refreshUnread]);

  const value = useMemo(
    () => ({ unreadCount, refreshUnread, setUnreadCount }),
    [unreadCount, refreshUnread],
  );
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
