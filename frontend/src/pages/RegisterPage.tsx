import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { toApiError } from '../api/errors';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/FormField';
import { PasswordChecklist } from '../components/ui/PasswordChecklist';
import { Alert } from '../components/ui/States';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  hasErrors,
  LIMITS,
  validateEmail,
  validatePassword,
  validateRequiredLength,
  type Errors,
} from '../utils/validation';
import { AuthLayout } from './AuthLayout';

type Field = 'full_name' | 'email' | 'department' | 'password' | 'confirm';

export default function RegisterPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<Record<Field, string>>({
    full_name: '',
    email: '',
    department: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Errors<Field>>({});
  const [formError, setFormError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const update = (field: Field) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const validate = (): Errors<Field> => ({
    full_name: validateRequiredLength('Full name', form.full_name, LIMITS.fullName),
    email: validateEmail(form.email),
    department:
      form.department.length > LIMITS.department.max
        ? `Department must be at most ${LIMITS.department.max} characters`
        : undefined,
    password: validatePassword(form.password),
    confirm: form.confirm !== form.password ? 'Passwords do not match' : undefined,
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    setSubmitting(true);
    setFormError(undefined);
    try {
      await authApi.register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        department: form.department.trim() || null,
        password: form.password,
      });
      await login(form.email.trim(), form.password);
      showToast('success', 'Your account has been created.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const apiError = toApiError(err);
      setErrors((current) => ({ ...current, ...apiError.fieldErrors }));
      setFormError(apiError.message);
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Employee self-registration">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <TextField label="Full name" autoComplete="name" required value={form.full_name} onChange={update('full_name')} error={errors.full_name} maxLength={LIMITS.fullName.max} />
        <TextField label="Work email" type="email" autoComplete="email" required value={form.email} onChange={update('email')} error={errors.email} />
        <TextField label="Department" autoComplete="organization-title" value={form.department} onChange={update('department')} error={errors.department} hint="Optional" maxLength={LIMITS.department.max} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={update('password')}
          error={errors.password}
          hint={<PasswordChecklist password={form.password} />}
        />
        {errors.password && <PasswordChecklist password={form.password} />}
        <TextField label="Confirm password" type="password" autoComplete="new-password" required value={form.confirm} onChange={update('confirm')} error={errors.confirm} />
        <Button type="submit" className="w-full" loading={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-blue-700 hover:underline">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
