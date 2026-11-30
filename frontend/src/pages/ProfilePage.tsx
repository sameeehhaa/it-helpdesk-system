import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toApiError } from '../api/errors';
import { usersApi } from '../api/users';
import { ActiveBadge, RoleBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, PageHeader } from '../components/ui/Card';
import { TextField } from '../components/ui/FormField';
import { Alert } from '../components/ui/States';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDate } from '../utils/format';
import { hasErrors, LIMITS, validateRequiredLength, type Errors } from '../utils/validation';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [department, setDepartment] = useState(user?.department ?? '');
  const [errors, setErrors] = useState<Errors<'full_name' | 'department'>>({});
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  if (!user) return null;
  const dirty = fullName.trim() !== user.full_name || (department.trim() || null) !== user.department;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = { full_name: validateRequiredLength('Full name', fullName, LIMITS.fullName) };
    setErrors(next);
    if (hasErrors(next)) return;
    setSaving(true);
    setFormError(undefined);
    try {
      const updated = await usersApi.updateProfile({
        full_name: fullName.trim(),
        department: department.trim() || null,
      });
      updateUser(updated);
      showToast('success', 'Profile updated');
    } catch (err) {
      const apiError = toApiError(err);
      setErrors(apiError.fieldErrors);
      setFormError(apiError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="My profile" description="View your account and update your details." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Account">
          <dl className="space-y-3 text-sm">
            <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900">{user.email}</dd></div>
            <div><dt className="text-slate-500">Role</dt><dd className="mt-1"><RoleBadge role={user.role} /></dd></div>
            <div><dt className="text-slate-500">Status</dt><dd className="mt-1"><ActiveBadge active={user.is_active} /></dd></div>
            <div><dt className="text-slate-500">Member since</dt><dd className="text-slate-900">{formatDate(user.created_at)}</dd></div>
          </dl>
          <Link to="/change-password" className="mt-4 inline-block text-sm font-medium text-blue-700 hover:underline">Change password</Link>
        </Card>
        <Card title="Edit details" className="lg:col-span-2">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {formError && <Alert>{formError}</Alert>}
            <TextField label="Full name" required value={fullName} maxLength={LIMITS.fullName.max} onChange={(e) => setFullName(e.target.value)} error={errors.full_name} />
            <TextField label="Department" value={department} maxLength={LIMITS.department.max} onChange={(e) => setDepartment(e.target.value)} error={errors.department} />
            <p className="text-xs text-slate-500">Your email address and role can only be changed by an administrator.</p>
            <div className="flex justify-end">
              <Button type="submit" loading={saving} disabled={!dirty}>Save changes</Button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
