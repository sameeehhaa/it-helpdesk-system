import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ticketsApi } from '../../api/tickets';
import { makeTicket, renderWithProviders } from '../../test/utils';
import { TicketListView } from './TicketListView';

vi.mock('../../api/tickets', () => ({ ticketsApi: { list: vi.fn(), myTickets: vi.fn() } }));
vi.mock('../../api/users', () => ({ usersApi: { itStaff: vi.fn().mockResolvedValue([]) } }));

const page = (items = [makeTicket()], total = items.length) => ({
  items,
  total,
  page: 1,
  page_size: 10,
  total_pages: Math.ceil(total / 10),
});

describe('TicketListView', () => {
  beforeEach(() => {
    vi.mocked(ticketsApi.list).mockReset();
    vi.mocked(ticketsApi.myTickets).mockReset();
  });

  it('lists tickets with status and priority badges', async () => {
    vi.mocked(ticketsApi.myTickets).mockResolvedValue(
      page([
        makeTicket({ id: 1, ticket_number: 'HD-000001', status: 'in_progress', priority: 'critical' }),
        makeTicket({ id: 2, ticket_number: 'HD-000002', title: 'Email bounce', status: 'resolved', priority: 'low' }),
      ]),
    );
    renderWithProviders(<TicketListView scope="mine" />);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('link', { name: 'HD-000001' })).toHaveAttribute('href', '/tickets/1');
    expect(within(table).getByText('In Progress')).toBeInTheDocument();
    expect(within(table).getByText('Critical')).toBeInTheDocument();
    expect(within(table).getByText('Resolved')).toBeInTheDocument();
    expect(screen.getByText(/showing/i)).toHaveTextContent('Showing 1–2 of 2');
  });

  it('sends filters from the URL to the server', async () => {
    vi.mocked(ticketsApi.list).mockResolvedValue(page());
    renderWithProviders(<TicketListView scope="all" showAssigneeFilter />, {
      route: '/tickets?status=open,reopened&priority=high&assignee=unassigned&sort=priority:desc',
    });
    await screen.findByRole('table');
    expect(ticketsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({
        status: ['open', 'reopened'],
        priority: ['high'],
        unassigned: true,
        sort_by: 'priority',
        sort_order: 'desc',
        page: 1,
      }),
    );
  });

  it('requests the next page from the server', async () => {
    vi.mocked(ticketsApi.list).mockResolvedValue({ ...page([makeTicket()], 25), total_pages: 3 });
    renderWithProviders(<TicketListView scope="all" />, { route: '/tickets' });
    await screen.findByRole('table');
    await userEvent.setup().click(screen.getByRole('button', { name: /next/i }));
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('shows an empty state', async () => {
    vi.mocked(ticketsApi.myTickets).mockResolvedValue(page([]));
    renderWithProviders(<TicketListView scope="mine" />);
    expect(await screen.findByText('No tickets yet')).toBeInTheDocument();
  });

  it('shows a loading state first', () => {
    vi.mocked(ticketsApi.myTickets).mockReturnValue(new Promise(() => {}));
    renderWithProviders(<TicketListView scope="mine" />);
    expect(screen.getByRole('status', { name: /loading tickets/i })).toBeInTheDocument();
  });
});
