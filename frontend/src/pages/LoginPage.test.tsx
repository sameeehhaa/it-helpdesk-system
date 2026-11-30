import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { ApiError } from '../api/errors';
import { makeUser, mockAuth, renderWithProviders } from '../test/utils';
import LoginPage from './LoginPage';

function setup(login = vi.fn()) {
  const auth = mockAuth({ user: null, status: 'unauthenticated', login });
  renderWithProviders(<LoginPage />, {
    route: '/login',
    path: '/login',
    auth,
    routes: <Route path="/dashboard" element={<p>Dashboard page</p>} />,
  });
  return { login, user: userEvent.setup() };
}

describe('LoginPage', () => {
  it('shows validation errors and does not submit an empty form', async () => {
    const { login, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('rejects an invalid email format', async () => {
    const { login, user } = setup();
    await user.type(screen.getByLabelText(/email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/password/i), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in and navigates to the dashboard', async () => {
    const login = vi.fn().mockResolvedValue(makeUser());
    const { user } = setup(login);
    await user.type(screen.getByLabelText(/email/i), 'emma@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret!123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(login).toHaveBeenCalledWith('emma@example.com', 'Secret!123');
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
  });

  it('shows the API error message on failure', async () => {
    const login = vi.fn().mockRejectedValue(new ApiError('Invalid email or password', 401, 'INVALID_CREDENTIALS'));
    const { user } = setup(login);
    await user.type(screen.getByLabelText(/email/i), 'emma@example.com');
    await user.type(screen.getByLabelText(/password/i), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  });

  it('disables the button while signing in (no duplicate submissions)', async () => {
    let resolve: (value: unknown) => void = () => {};
    const login = vi.fn().mockReturnValue(new Promise((r) => (resolve = r)));
    const { user } = setup(login);
    await user.type(screen.getByLabelText(/email/i), 'emma@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret!123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const button = screen.getByRole('button', { name: /signing in/i });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(login).toHaveBeenCalledTimes(1);
    resolve(makeUser());
    await waitFor(() => expect(screen.getByText('Dashboard page')).toBeInTheDocument());
  });
});
