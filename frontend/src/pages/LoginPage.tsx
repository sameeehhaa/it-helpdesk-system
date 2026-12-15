import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, type Location } from 'react-router-dom';
import { getErrorMessage } from '../api/errors';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/FormField';
import { Alert } from '../components/ui/States';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { hasErrors, validateEmail, type Errors } from '../utils/validation';
import { AuthLayout } from './AuthLayout';

export default function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors<'email' | 'password'>>({});
  const [formError, setFormError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = {
      email: validateEmail(email),
      password: password ? undefined : 'Password is required',
    };
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    setSubmitting(true);
    setFormError(undefined);
    try {
      const user = await login(email.trim(), password);
      showToast('success', `Welcome back, ${user.full_name}`);
      const from = (location.state as { from?: Location } | null)?.from?.pathname;
      navigate(from && from !== '/login' ? from : '/dashboard', { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Welcome to IT Helpdesk" subtitle="Report issues and track your support requests">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <Button type="submit" className="w-full" loading={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        New employee?{' '}
        <Link to="/register" className="font-medium text-blue-700 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
