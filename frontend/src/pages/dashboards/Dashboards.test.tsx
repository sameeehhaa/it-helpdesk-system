import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../api/errors';
import { ticketsApi } from '../../api/tickets';
import type { TicketSummary } from '../../types/ticket';
import { makeTicket, makeUser, mockAuth, renderWithProviders } from '../../test/utils';
import DashboardPage from '../DashboardPage';

vi.mock('../../api/tickets', () => ({ ticketsApi: { summary: vi.fn() } }));

const counts = { open: 2, assigned: 1, in_progress: 3, on_hold: 1, resolved: 4, closed: 1, reopened: 0 };

function summary(overrides: Partial<TicketSummary> = {}): TicketSummary {
  return {
    scope: 'mine',
    total: 12,
    active: 7,
    status_counts: counts,
    high_priority_active: 2,
    unassigned: null,
    assigned_to_me_active: null,
    recent_tickets: [makeTicket({ title: 'VPN keeps dropping', status: 'in_progress' })],
    workload: null,
    ...overrides,
  };
}

function statValue(label: string) {
  return screen.getByText(label, { selector: 'p' }).nextElementSibling?.textContent;
}

describe('Employee dashboard', () => {
  beforeEach(() => {
    vi.mocked(ticketsApi.summary).mockReset();
  });

  it('shows a loading state, then ticket statistics and recent tickets', async () => {
    vi.mocked(ticketsApi.summary).mockResolvedValue(summary());
    renderWithProviders(<DashboardPage />);
    expect(screen.getByRole('status', { name: /loading dashboard/i })).toBeInTheDocument();
    expect(await screen.findByText('VPN keeps dropping')).toBeInTheDocument();
    expect(statValue('Total tickets')).toBe('12');
    expect(statValue('Open')).toBe('3'); // open + assigned + reopened
    expect(statValue('In progress')).toBe('4'); // in progress + on hold
    expect(statValue('Resolved')).toBe('5'); // resolved + closed
    expect(screen.getByText('In Progress')).toBeInTheDocument(); // status badge
    expect(screen.getByRole('link', { name: /create ticket/i })).toHaveAttribute('href', '/tickets/new');
  });

  it('shows an error with retry', async () => {
    vi.mocked(ticketsApi.summary)
      .mockRejectedValueOnce(new ApiError('Unable to reach the server.', 0, 'NETWORK_ERROR'))
      .mockResolvedValueOnce(summary());
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Unable to reach the server.')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('VPN keeps dropping')).toBeInTheDocument();
  });
});

describe('IT staff dashboard', () => {
  it('shows queue figures and team workload', async () => {
    vi.mocked(ticketsApi.summary).mockResolvedValue(
      summary({
        scope: 'all',
        unassigned: 5,
        assigned_to_me_active: 2,
        workload: [{ id: 2, full_name: 'Ian Support', email: 'ian@example.com', role: 'it_staff', department: null, active_tickets: 2 }],
      }),
    );
    renderWithProviders(<DashboardPage />, { auth: mockAuth({ user: makeUser({ id: 2, role: 'it_staff' }) }) });
    expect(await screen.findByText('IT support dashboard')).toBeInTheDocument();
    expect(statValue('Unassigned')).toBe('5');
    expect(statValue('Assigned to me')).toBe('2');
    expect(statValue('High priority')).toBe('2');
    expect(screen.getByText('Ian Support')).toBeInTheDocument();
  });
});
