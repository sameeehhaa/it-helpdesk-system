import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { ApiError } from '../api/errors';
import { ticketsApi } from '../api/tickets';
import { renderWithProviders } from '../test/utils';
import CreateTicketPage from './CreateTicketPage';

vi.mock('../api/tickets', () => ({ ticketsApi: { create: vi.fn() } }));

function setup() {
  renderWithProviders(<CreateTicketPage />, {
    route: '/tickets/new',
    path: '/tickets/new',
    routes: <Route path="/tickets/:id" element={<p>Ticket details page</p>} />,
  });
  return userEvent.setup();
}

describe('CreateTicketPage', () => {
  beforeEach(() => {
    vi.mocked(ticketsApi.create).mockReset();
  });

  it('validates title, description and category', async () => {
    const user = setup();
    await user.type(screen.getByLabelText(/^title/i), 'abc');
    await user.click(screen.getByRole('button', { name: 'Submit ticket' }));
    expect(screen.getByText('Title must be at least 5 characters')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();
    expect(screen.getByText('Select a category', { selector: '[role="alert"]' })).toBeInTheDocument();
    expect(ticketsApi.create).not.toHaveBeenCalled();
  });

  it('submits a valid ticket, shows success and opens it', async () => {
    vi.mocked(ticketsApi.create).mockResolvedValue({
      ticket_id: 7,
      ticket_number: 'HD-000007',
      status: 'open',
    } as never);
    const user = setup();
    await user.type(screen.getByLabelText(/^title/i), '  Monitor flickers  ');
    await user.type(screen.getByLabelText(/^description/i), 'The external monitor flickers every few seconds.');
    await user.selectOptions(screen.getByLabelText(/^category/i), 'hardware');
    await user.selectOptions(screen.getByLabelText(/^priority/i), 'high');
    await user.click(screen.getByRole('button', { name: 'Submit ticket' }));

    expect(ticketsApi.create).toHaveBeenCalledWith({
      title: 'Monitor flickers',
      description: 'The external monitor flickers every few seconds.',
      category: 'hardware',
      priority: 'high',
    });
    expect(await screen.findByText('Ticket details page')).toBeInTheDocument();
    expect(screen.getByText('Ticket HD-000007 created successfully')).toBeInTheDocument();
  });

  it('shows server-side validation errors inline', async () => {
    const apiError = new ApiError('Request validation failed', 422, 'VALIDATION_ERROR', [
      { field: 'title', message: 'Title is not allowed', type: 'value_error' },
    ]);
    vi.mocked(ticketsApi.create).mockImplementation(() => Promise.reject(apiError));
    const user = setup();
    await user.type(screen.getByLabelText(/^title/i), 'Valid title here');
    await user.type(screen.getByLabelText(/^description/i), 'A sufficiently long description.');
    await user.selectOptions(screen.getByLabelText(/^category/i), 'software');
    await user.click(screen.getByRole('button', { name: 'Submit ticket' }));
    expect(await screen.findByText('Title is not allowed')).toBeInTheDocument();
    expect(screen.getByText('Request validation failed')).toBeInTheDocument();
  });
});
