import { createContext } from 'react';

export interface NotificationContextValue {
  unreadCount: number;
  refreshUnread: () => Promise<void>;
  setUnreadCount: (count: number) => void;
}

export const NotificationContext = createContext<NotificationContextValue | null>(null);
