import { render } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { NotificationContext } from '../context/notification-context';
import { ToastProvider } from '../context/ToastProvider';
import type { TicketListItem } from '../types/ticket';
import type { Role, User } from '../types/user';

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    full_name: 'Emma Employee',
    email: 'emma@example.com',
    role: 'employee',
    department: 'Finance',
    is_active: true,
    created_at: '2026-01-01T09:00:00Z',
    updated_at: '2026-01-01T09:00:00Z',
    ...overrides,
  };
}

export function makeTicket(overrides: Partial<TicketListItem> = {}): TicketListItem {
  return {
    id: 1,
    ticket_number: 'HD-000001',
    title: 'Laptop will not power on',
    category: 'hardware',
    priority: 'high',
    status: 'open',
    creator: { id: 1, full_name: 'Emma Employee', email: 'emma@example.com', role: 'employee', department: null },
    assignee: null,
    created_at: '2026-01-02T09:00:00Z',
    updated_at: '2026-01-02T09:00:00Z',
    ...overrides,
  };
}

export function mockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  const user = overrides.user === undefined ? makeUser() : overrides.user;
  return {
    user,
    status: user ? 'authenticated' : 'unauthenticated',
    isAuthenticated: !!user,
    role: user?.role ?? null,
    login: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    hasRole: (...roles: Role[]) => !!user && roles.includes(user.role),
    ...overrides,
  };
}

interface Options {
  route?: string;
  auth?: AuthContextValue;
  /** Route pattern for ``ui`` (default "*"). */
  path?: string;
  /** Extra routes, e.g. navigation targets to assert redirects. */
  routes?: ReactNode;
}

export function renderWithProviders(ui: ReactElement, options: Options = {}) {
  const auth = options.auth ?? mockAuth();
  return render(
    <MemoryRouter initialEntries={[options.route ?? '/']}>
      <ToastProvider>
        <AuthContext.Provider value={auth}>
          <NotificationContext.Provider
            value={{ unreadCount: 3, refreshUnread: vi.fn(async () => {}), setUnreadCount: vi.fn() }}
          >
            <Routes>
              <Route path={options.path ?? '*'} element={ui} />
              {options.routes}
            </Routes>
          </NotificationContext.Provider>
        </AuthContext.Provider>
      </ToastProvider>
    </MemoryRouter>,
  );
}
