import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { authApi } from '../api/auth';
import { ApiError } from '../api/errors';
import { makeUser, mockAuth, renderWithProviders } from '../test/utils';
import RegisterPage from './RegisterPage';

vi.mock('../api/auth', () => ({ authApi: { register: vi.fn() } }));

function setup() {
  const login = vi.fn().mockResolvedValue(makeUser());
  renderWithProviders(<RegisterPage />, {
    route: '/register',
    path: '/register',
    auth: mockAuth({ user: null, status: 'unauthenticated', login }),
    routes: <Route path="/dashboard" element={<p>Dashboard page</p>} />,
  });
  return { login, user: userEvent.setup() };
}

async function fill(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    // Exact label match (the visible "*" required marker is aria-hidden).
    await user.type(screen.getByLabelText(new RegExp(`^${label}\\*?$`, 'i')), value);
  }
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.mocked(authApi.register).mockReset();
  });

  it('validates required fields, password strength and confirmation', async () => {
    const { user } = setup();
    await fill(user, { 'Work email': 'bad', Password: 'weak', 'Confirm password': 'other' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Full name is required')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password does not meet the requirements')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it('registers, signs in and redirects', async () => {
    vi.mocked(authApi.register).mockResolvedValue(makeUser());
    const { user, login } = setup();
    await fill(user, {
      'Full name': 'New Person',
      'Work email': 'new@example.com',
      Password: 'Str0ng!Pass',
      'Confirm password': 'Str0ng!Pass',
    });
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(authApi.register).toHaveBeenCalledWith({
      full_name: 'New Person',
      email: 'new@example.com',
      department: null,
      password: 'Str0ng!Pass',
    });
    expect(login).toHaveBeenCalledWith('new@example.com', 'Str0ng!Pass');
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
  });

  it('shows a duplicate email error from the API', async () => {
    const apiError = new ApiError('An account with this email already exists', 409, 'EMAIL_ALREADY_REGISTERED');
    vi.mocked(authApi.register).mockImplementation(() => Promise.reject(apiError));
    const { user } = setup();
    await fill(user, {
      'Full name': 'New Person',
      'Work email': 'taken@example.com',
      Password: 'Str0ng!Pass',
      'Confirm password': 'Str0ng!Pass',
    });
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('An account with this email already exists')).toBeInTheDocument();
  });
});
