import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { toApiError } from '../api/errors';
import { Button } from '../components/ui/Button';
import { Card, PageHeader } from '../components/ui/Card';
import { TextField } from '../components/ui/FormField';
import { PasswordChecklist } from '../components/ui/PasswordChecklist';
import { Alert } from '../components/ui/States';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { hasErrors, validatePassword, type Errors } from '../utils/validation';

type Field = 'current' | 'next' | 'confirm';

export default function ChangePasswordPage() {
  const { updateUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<Field, string>>({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Errors<Field>>({});
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const set = (field: Field) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const next: Errors<Field> = {
      current: values.current ? undefined : 'Current password is required',
      next:
        validatePassword(values.next) ??
        (values.next === values.current ? 'New password must be different from the current one' : undefined),
      confirm: values.confirm !== values.next ? 'Passwords do not match' : undefined,
    };
    setErrors(next);
    if (hasErrors(next)) return;

    setSaving(true);
    setFormError(undefined);
    try {
      const data = await authApi.changePassword(values.current, values.next);
      updateUser(data.user);
      showToast('success', 'Password changed. Other sessions have been signed out.');
      navigate('/profile');
    } catch (err) {
      const apiError = toApiError(err);
      if (apiError.code === 'INVALID_CURRENT_PASSWORD') setErrors({ current: apiError.message });
      else setFormError(apiError.message);
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Change password" description="Changing your password signs you out of other devices." />
      <Card className="max-w-xl">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError && <Alert>{formError}</Alert>}
          <TextField label="Current password" type="password" autoComplete="current-password" required value={values.current} onChange={set('current')} error={errors.current} />
          <TextField label="New password" type="password" autoComplete="new-password" required value={values.next} onChange={set('next')} error={errors.next} hint={<PasswordChecklist password={values.next} />} />
          {errors.next && <PasswordChecklist password={values.next} />}
          <TextField label="Confirm new password" type="password" autoComplete="new-password" required value={values.confirm} onChange={set('confirm')} error={errors.confirm} />
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>Change password</Button>
          </div>
        </form>
      </Card>
    </>
  );
}
