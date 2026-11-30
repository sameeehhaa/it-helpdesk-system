import { screen, within } from '@testing-library/react';
import type { Role } from '../../types/user';
import { makeUser, mockAuth, renderWithProviders } from '../../test/utils';
import { SidebarNav } from './Sidebar';

function navLabels(role: Role) {
  renderWithProviders(<SidebarNav />, { auth: mockAuth({ user: makeUser({ role }) }) });
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent?.replace(/\d+ unread$/, '').trim());
}

describe('Role-based navigation', () => {
  it('employees see only employee features', () => {
    const labels = navLabels('employee');
    expect(labels).toEqual(['Dashboard', 'Create Ticket', 'My Tickets', 'Notifications', 'Profile']);
  });

  it('IT staff also see all tickets but not user management', () => {
    const labels = navLabels('it_staff');
    expect(labels).toContain('All Tickets');
    expect(labels).not.toContain('User Management');
  });

  it('administrators see everything', () => {
    const labels = navLabels('admin');
    expect(labels).toContain('All Tickets');
    expect(labels).toContain('User Management');
  });

  it('shows the unread notification count', () => {
    renderWithProviders(<SidebarNav />);
    expect(screen.getByRole('link', { name: /notifications 3 unread/i })).toBeInTheDocument();
  });
});
