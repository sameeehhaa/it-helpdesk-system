import type { IconName } from '../ui/Icon';
import type { Role } from '../../types/user';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  roles?: Role[]; // undefined = every role
  end?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/tickets/new', label: 'Create Ticket', icon: 'plus' },
  { to: '/tickets/mine', label: 'My Tickets', icon: 'ticket' },
  { to: '/tickets', label: 'All Tickets', icon: 'list', roles: ['it_staff', 'admin'], end: true },
  { to: '/users', label: 'User Management', icon: 'users', roles: ['admin'] },
  { to: '/notifications', label: 'Notifications', icon: 'bell' },
  { to: '/profile', label: 'Profile', icon: 'user' },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
