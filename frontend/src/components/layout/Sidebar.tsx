import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { Icon } from '../ui/Icon';
import { navItemsFor } from './navigation';

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  if (!user) return null;

  return (
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 px-3 py-4">
      {navItemsFor(user.role).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end ?? false}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              isActive ? 'bg-blue-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`
          }
        >
          <Icon name={item.icon} className="h-5 w-5 shrink-0" />
          <span className="flex-1">{item.label}</span>{' '}
          {item.to === '/notifications' && unreadCount > 0 && (
            <span className="rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}{' '}
              <span className="sr-only">unread</span>
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function Brand() {
  return (
    <div className="flex h-16 items-center gap-2 border-b border-slate-800 px-5">
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-700 text-white">
        <Icon name="ticket" className="h-5 w-5" />
      </span>
      <span className="text-base font-semibold text-white">IT Helpdesk</span>
    </div>
  );
}
