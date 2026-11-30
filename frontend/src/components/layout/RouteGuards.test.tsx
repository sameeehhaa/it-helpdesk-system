import { screen } from '@testing-library/react';
import { Route } from 'react-router-dom';
import { makeUser, mockAuth, renderWithProviders } from '../../test/utils';
import { ProtectedRoute, PublicOnlyRoute } from './RouteGuards';

const targets = (
  <>
    <Route path="/login" element={<p>Login page</p>} />
    <Route path="/unauthorized" element={<p>Unauthorized page</p>} />
    <Route path="/dashboard" element={<p>Dashboard page</p>} />
  </>
);

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to login', () => {
    renderWithProviders(
      <ProtectedRoute><p>Secret</p></ProtectedRoute>,
      { route: '/users', path: '/users', auth: mockAuth({ user: null }), routes: targets },
    );
    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
  });

  it('shows a loader while the session is being restored', () => {
    renderWithProviders(
      <ProtectedRoute><p>Secret</p></ProtectedRoute>,
      { auth: mockAuth({ user: null, status: 'loading' }) },
    );
    expect(screen.getByRole('status', { name: /checking your session/i })).toBeInTheDocument();
  });

  it('sends users without the required role to the unauthorized page', () => {
    renderWithProviders(
      <ProtectedRoute roles={['admin']}><p>Admin area</p></ProtectedRoute>,
      { route: '/users', path: '/users', auth: mockAuth({ user: makeUser({ role: 'it_staff' }) }), routes: targets },
    );
    expect(screen.getByText('Unauthorized page')).toBeInTheDocument();
  });

  it('renders children for an allowed role', () => {
    renderWithProviders(
      <ProtectedRoute roles={['admin']}><p>Admin area</p></ProtectedRoute>,
      { auth: mockAuth({ user: makeUser({ role: 'admin' }) }) },
    );
    expect(screen.getByText('Admin area')).toBeInTheDocument();
  });
});

describe('PublicOnlyRoute', () => {
  it('redirects signed-in users to the dashboard', () => {
    renderWithProviders(
      <PublicOnlyRoute><p>Login form</p></PublicOnlyRoute>,
      { route: '/login', path: '/login', routes: <Route path="/dashboard" element={<p>Dashboard page</p>} /> },
    );
    expect(screen.getByText('Dashboard page')).toBeInTheDocument();
  });
});
