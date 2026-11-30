import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toApiError, getErrorMessage } from '../api/errors';
import { usersApi } from '../api/users';
import { ActiveBadge, RoleBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, PageHeader } from '../components/ui/Card';
import { SelectField, TextField } from '../components/ui/FormField';
import { Icon } from '../components/ui/Icon';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import { PasswordChecklist } from '../components/ui/PasswordChecklist';
import { PageLoader } from '../components/ui/Spinner';
import { EmptyState, ErrorState } from '../components/ui/States';
import { ROLE_LABELS, ROLES } from '../constants/tickets';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useFetch } from '../hooks/useFetch';
import { useToast } from '../hooks/useToast';
import type { Role, User, UserListParams } from '../types/user';
import { formatDate } from '../utils/format';
import {
  hasErrors,
  LIMITS,
  validateEmail,
  validatePassword,
  validateRequiredLength,
  type Errors,
} from '../utils/validation';

const PAGE_SIZE = 10;

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(search);
  // Page number is remembered per search text, so a new search starts at page 1.
  const [pageState, setPageState] = useState({ page: 1, search: debouncedSearch });
  const page = pageState.search === debouncedSearch ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ page: next, search: debouncedSearch });
  const role = (searchParams.get('role') as Role | null) ?? '';
  const active = searchParams.get('active') ?? '';

  const setFilter = (key: string, value: string) => {
    setPage(1);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const params = useMemo<UserListParams>(
    () => ({
      page,
      page_size: PAGE_SIZE,
      search: debouncedSearch.trim() || undefined,
      role: role || undefined,
      is_active: active === '' ? undefined : active === 'true',
      sort_by: 'created_at',
      sort_order: 'desc',
    }),
    [page, debouncedSearch, role, active],
  );
  const { data, error, loading, reload } = useFetch(() => usersApi.list(params), [params]);

  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const toggleStatus = async () => {
    if (!statusTarget) return;
    setStatusBusy(true);
    try {
      const updated = await usersApi.setStatus(statusTarget.id, !statusTarget.is_active);
      showToast('success', `${updated.full_name} ${updated.is_active ? 'activated' : 'deactivated'}`);
      reload();
    } catch (err) {
      showToast('error', getErrorMessage(err));
    } finally {
      setStatusBusy(false);
      setStatusTarget(null);
    }
  };

  const controlClass =
    'block w-full rounded-md border-0 bg-white px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-blue-700';

  return (
    <>
      <PageHeader
        title="User management"
        description="Create accounts, assign roles and manage access."
        actions={<Button icon={<Icon name="plus" className="h-4 w-4" />} onClick={() => setEditing('new')}>New user</Button>}
      />
      <Card bodyClassName="">
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
          <div>
            <label htmlFor="user-search" className="sr-only">Search users</label>
            <input id="user-search" type="search" className={controlClass} placeholder="Search name or email" value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label htmlFor="user-role" className="sr-only">Role</label>
            <select id="user-role" className={controlClass} value={role} onChange={(e) => setFilter('role', e.target.value)}>
              <option value="">All roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="user-active" className="sr-only">Status</label>
            <select id="user-active" className={controlClass} value={active} onChange={(e) => setFilter('active', e.target.value)}>
              <option value="">Active and inactive</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </select>
          </div>
        </div>

        {loading && !data ? (
          <PageLoader label="Loading users..." />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : data && data.items.length === 0 ? (
          <EmptyState title="No users found" description="Try a different search or filter." />
        ) : data ? (
          <div className={loading ? 'opacity-60' : ''}>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3">Name</th>
                    <th scope="col" className="hidden px-4 py-3 md:table-cell">Department</th>
                    <th scope="col" className="px-4 py-3">Role</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="hidden px-4 py-3 lg:table-cell">Joined</th>
                    <th scope="col" className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.items.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{u.full_name}{isSelf && <span className="text-slate-500"> (you)</span>}</p>
                          <p className="text-slate-600">{u.email}</p>
                        </td>
                        <td className="hidden px-4 py-3 text-slate-700 md:table-cell">{u.department ?? '—'}</td>
                        <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                        <td className="px-4 py-3"><ActiveBadge active={u.is_active} /></td>
                        <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 lg:table-cell">{formatDate(u.created_at)}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setEditing(u)} aria-label={`Edit ${u.full_name}`}>Edit</Button>
                            {!isSelf && (
                              <Button size="sm" variant={u.is_active ? 'ghost' : 'secondary'} className={u.is_active ? 'text-red-700' : ''} onClick={() => setStatusTarget(u)}>
                                {u.is_active ? 'Deactivate' : 'Activate'}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.total_pages} total={data.total} pageSize={data.page_size} onPageChange={setPage} />
          </div>
        ) : null}
      </Card>

      {editing && (
        <UserFormModal
        key={editing === 'new' ? 'new' : editing.id}
        target={editing}
        isSelf={editing !== 'new' && editing.id === currentUser?.id}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          setEditing(null);
          showToast('success', created ? `${saved.full_name} created` : `${saved.full_name} updated`);
          reload();
        }}
        />
      )}

      <ConfirmDialog
        open={!!statusTarget}
        tone={statusTarget?.is_active ? 'danger' : 'primary'}
        title={statusTarget?.is_active ? 'Deactivate user?' : 'Activate user?'}
        message={
          statusTarget?.is_active
            ? `${statusTarget.full_name} will be signed out and will no longer be able to sign in.`
            : `${statusTarget?.full_name} will be able to sign in again.`
        }
        confirmLabel={statusTarget?.is_active ? 'Deactivate' : 'Activate'}
        loading={statusBusy}
        onConfirm={toggleStatus}
        onCancel={() => setStatusTarget(null)}
      />
    </>
  );
}

type Field = 'full_name' | 'email' | 'password' | 'department' | 'role';

interface UserFormModalProps {
  target: User | 'new';
  isSelf: boolean;
  onClose: () => void;
  onSaved: (user: User, created: boolean) => void;
}

function UserFormModal({ target, isSelf, onClose, onSaved }: UserFormModalProps) {
  const creating = target === 'new';
  const [form, setForm] = useState(() =>
    target === 'new'
      ? { full_name: '', email: '', password: '', department: '', role: 'employee' as Role }
      : { full_name: target.full_name, email: target.email, password: '', department: target.department ?? '', role: target.role },
  );
  const [errors, setErrors] = useState<Errors<Field>>({});
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const next: Errors<Field> = {
      full_name: validateRequiredLength('Full name', form.full_name, LIMITS.fullName),
      email: validateEmail(form.email),
      password: creating ? validatePassword(form.password) : undefined,
    };
    setErrors(next);
    if (hasErrors(next)) return;

    setSaving(true);
    setFormError(undefined);
    try {
      if (target === 'new') {
        const created = await usersApi.create({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          department: form.department.trim() || null,
        });
        onSaved(created, true);
      } else {
        const updated = await usersApi.update(target.id, {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          department: form.department.trim() || null,
          ...(isSelf ? {} : { role: form.role }),
        });
        onSaved(updated, false);
      }
    } catch (err) {
      const apiError = toApiError(err);
      setErrors(apiError.fieldErrors);
      setFormError(apiError.message);
    } finally {
      setSaving(false);
    }
  };

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <Modal
      open
      title={creating ? 'Create user' : 'Edit user'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving}>{creating ? 'Create user' : 'Save changes'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
        <TextField label="Full name" required value={form.full_name} onChange={set('full_name')} error={errors.full_name} maxLength={LIMITS.fullName.max} />
        <TextField label="Email" type="email" required value={form.email} onChange={set('email')} error={errors.email} />
        {creating && (
          <TextField label="Initial password" type="password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password} hint={<PasswordChecklist password={form.password} />} />
        )}
        <TextField label="Department" value={form.department} onChange={set('department')} maxLength={LIMITS.department.max} error={errors.department} />
        <SelectField label="Role" value={form.role} onChange={set('role')} disabled={isSelf} hint={isSelf ? 'You cannot change your own role.' : undefined} error={errors.role}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </SelectField>
      </div>
    </Modal>
  );
}
