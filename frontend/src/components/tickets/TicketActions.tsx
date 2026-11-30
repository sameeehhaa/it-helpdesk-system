import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/errors';
import { ticketsApi } from '../../api/tickets';
import { usersApi } from '../../api/users';
import {
  allowedTransitions,
  CATEGORIES,
  CATEGORY_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../../constants/tickets';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { Ticket, TicketCategory, TicketPriority, TicketStatus } from '../../types/ticket';
import type { StaffWorkload } from '../../types/user';
import { LIMITS, validateRequiredLength, type Errors } from '../../utils/validation';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { SelectField, TextAreaField, TextField } from '../ui/FormField';
import { ConfirmDialog, Modal } from '../ui/Modal';

interface TicketActionsProps {
  ticket: Ticket;
  onUpdated: (ticket: Ticket) => void;
}

const EMPLOYEE_ACTION_LABELS: Partial<Record<TicketStatus, string>> = {
  closed: 'Close ticket',
  reopened: 'Reopen ticket',
};

export function TicketActions({ ticket, onUpdated }: TicketActionsProps) {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isStaff = hasRole('it_staff', 'admin');
  const isAdmin = hasRole('admin');
  const isCreator = ticket.creator.id === user?.id;
  const finished = ticket.status === 'resolved' || ticket.status === 'closed';

  const [busy, setBusy] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffWorkload[]>([]);
  const [assigneeId, setAssigneeId] = useState('');
  const [targetStatus, setTargetStatus] = useState<TicketStatus | ''>('');
  const [resolutionNotes, setResolutionNotes] = useState(ticket.resolution_notes ?? '');
  const [statusError, setStatusError] = useState<string>();
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const [confirm, setConfirm] = useState<null | 'delete' | 'unassign' | TicketStatus>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!isStaff) return;
    usersApi.itStaff().then(setStaff).catch(() => setStaff([]));
  }, [isStaff, ticket.assignee?.id]);

  const transitions = useMemo(
    () =>
      allowedTransitions(ticket.status, {
        isStaff,
        isCreator,
        hasAssignee: !!ticket.assignee,
      }),
    [ticket.status, ticket.assignee, isStaff, isCreator],
  );

  const run = async (key: string, action: () => Promise<Ticket>, success: string) => {
    setBusy(key);
    try {
      const updated = await action();
      onUpdated(updated);
      showToast('success', success);
      return true;
    } catch (err) {
      showToast('error', getErrorMessage(err));
      return false;
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  const applyStatus = async (status: TicketStatus) => {
    if (status === 'resolved') {
      const error = validateRequiredLength('Resolution notes', resolutionNotes, LIMITS.resolution);
      if (error) return setStatusError(error);
    }
    setStatusError(undefined);
    await run(
      'status',
      () =>
        ticketsApi.changeStatus(ticket.id, {
          status,
          resolution_notes:
            status === 'resolved' && resolutionNotes.trim() !== (ticket.resolution_notes ?? '')
              ? resolutionNotes.trim()
              : undefined,
        }),
      `Ticket marked as ${STATUS_LABELS[status]}`,
    );
  };

  const handleDelete = async () => {
    setBusy('delete');
    try {
      await ticketsApi.remove(ticket.id);
      showToast('success', `Ticket ${ticket.ticket_number} deleted`);
      navigate('/tickets', { replace: true });
    } catch (err) {
      showToast('error', getErrorMessage(err));
      setBusy(null);
      setConfirm(null);
    }
  };

  const canEdit =
    ticket.status !== 'closed' && (isStaff || (isCreator && ticket.status === 'open'));

  return (
    <div className="space-y-4">
      {isStaff && (
        <Card title="Assignment">
          <p className="mb-3 text-sm text-slate-700">
            Assigned to:{' '}
            <span className="font-medium">{ticket.assignee?.full_name ?? 'Unassigned'}</span>
          </p>
          {finished ? (
            <p className="text-sm text-slate-500">Reopen the ticket to change its assignment.</p>
          ) : (
            <div className="space-y-2">
              <SelectField
                label="Assign to IT staff"
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
              >
                <option value="">Select a staff member</option>
                {staff
                  .filter((member) => member.id !== ticket.assignee?.id)
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name} ({member.active_tickets} active)
                    </option>
                  ))}
              </SelectField>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={!assigneeId}
                  loading={busy === 'assign'}
                  onClick={async () => {
                    if (await run('assign', () => ticketsApi.assign(ticket.id, Number(assigneeId)), 'Ticket assigned')) {
                      setAssigneeId('');
                    }
                  }}
                >
                  Assign
                </Button>
                {user?.role === 'it_staff' && ticket.assignee?.id !== user.id && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === 'self'}
                    onClick={() => run('self', () => ticketsApi.assign(ticket.id, user.id), 'Ticket assigned to you')}
                  >
                    Assign to me
                  </Button>
                )}
                {ticket.assignee && (
                  <Button size="sm" variant="ghost" onClick={() => setConfirm('unassign')}>
                    Unassign
                  </Button>
                )}
              </div>
            </div>
          )}
        </Card>
      )}

      {transitions.length > 0 && (
        <Card title="Status">
          {isStaff ? (
            <div className="space-y-3">
              <SelectField
                label="Change status to"
                value={targetStatus}
                onChange={(event) => setTargetStatus(event.target.value as TicketStatus)}
              >
                <option value="">Select a status</option>
                {transitions.map((status) => (
                  <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                ))}
              </SelectField>
              {targetStatus === 'resolved' && (
                <TextAreaField
                  label="Resolution notes"
                  required
                  rows={4}
                  value={resolutionNotes}
                  maxLength={LIMITS.resolution.max}
                  onChange={(event) => setResolutionNotes(event.target.value)}
                  error={statusError}
                  hint="Explain how the issue was resolved. The employee will see this."
                />
              )}
              <Button
                size="sm"
                disabled={!targetStatus}
                loading={busy === 'status'}
                onClick={() =>
                  targetStatus === 'closed' ? setConfirm('closed') : targetStatus && applyStatus(targetStatus)
                }
              >
                Update status
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {transitions.map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={status === 'reopened' ? 'secondary' : 'primary'}
                  loading={busy === 'status'}
                  onClick={() => setConfirm(status)}
                >
                  {status === 'closed' && ticket.status === 'resolved'
                    ? 'Confirm resolution & close'
                    : (EMPLOYEE_ACTION_LABELS[status] ?? STATUS_LABELS[status])}
                </Button>
              ))}
            </div>
          )}
        </Card>
      )}

      {isStaff && ticket.status !== 'closed' && (
        <Card title="Priority">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <SelectField
                label="Priority"
                value={priority}
                onChange={(event) => setPriority(event.target.value as TicketPriority)}
              >
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </SelectField>
            </div>
            <Button
              size="sm"
              className="mb-0.5"
              disabled={priority === ticket.priority}
              loading={busy === 'priority'}
              onClick={() => run('priority', () => ticketsApi.changePriority(ticket.id, priority), 'Priority updated')}
            >
              Save
            </Button>
          </div>
        </Card>
      )}

      {(canEdit || isAdmin) && (
        <Card title="Manage">
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                Edit details
              </Button>
            )}
            {isAdmin && (
              <Button size="sm" variant="danger" onClick={() => setConfirm('delete')}>
                Delete ticket
              </Button>
            )}
          </div>
        </Card>
      )}

      {editing && (
        <EditTicketModal
        ticket={ticket}
        allowResolution={isStaff}
        onClose={() => setEditing(false)}
        onSaved={(updated) => {
          setEditing(false);
          onUpdated(updated);
          showToast('success', 'Ticket updated');
        }}
        />
      )}

      <ConfirmDialog
        open={confirm === 'delete'}
        title="Delete ticket?"
        message={`${ticket.ticket_number} and all of its comments and history will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete ticket"
        loading={busy === 'delete'}
        onConfirm={handleDelete}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'unassign'}
        title="Unassign ticket?"
        message={`${ticket.assignee?.full_name ?? 'The assignee'} will be removed and the ticket returns to Open.`}
        confirmLabel="Unassign"
        loading={busy === 'unassign'}
        onConfirm={() => run('unassign', () => ticketsApi.unassign(ticket.id), 'Ticket unassigned')}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'closed' || confirm === 'reopened'}
        tone="primary"
        title={confirm === 'reopened' ? 'Reopen ticket?' : 'Close ticket?'}
        message={
          confirm === 'reopened'
            ? 'The ticket will be reopened so IT staff can continue working on it.'
            : 'Closed tickets cannot receive comments or changes unless reopened.'
        }
        confirmLabel={confirm === 'reopened' ? 'Reopen' : 'Close ticket'}
        loading={busy === 'status'}
        onConfirm={() => confirm && confirm !== 'delete' && confirm !== 'unassign' && applyStatus(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

interface EditTicketModalProps {
  ticket: Ticket;
  allowResolution: boolean;
  onClose: () => void;
  onSaved: (ticket: Ticket) => void;
}

type EditField = 'title' | 'description' | 'resolution_notes';

/** Mounted only while editing, so its form state always starts from the current ticket. */
function EditTicketModal({ ticket, allowResolution, onClose, onSaved }: EditTicketModalProps) {
  const [title, setTitle] = useState(ticket.title);
  const [description, setDescription] = useState(ticket.description);
  const [category, setCategory] = useState<TicketCategory>(ticket.category);
  const [resolution, setResolution] = useState(ticket.resolution_notes ?? '');
  const [errors, setErrors] = useState<Errors<EditField>>({});
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const next: Errors<EditField> = {
      title: validateRequiredLength('Title', title, LIMITS.title),
      description: validateRequiredLength('Description', description, LIMITS.description),
      resolution_notes:
        allowResolution && resolution.trim()
          ? validateRequiredLength('Resolution notes', resolution, LIMITS.resolution)
          : undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    const payload: Record<string, string> = {};
    if (title.trim() !== ticket.title) payload.title = title.trim();
    if (description.trim() !== ticket.description) payload.description = description.trim();
    if (category !== ticket.category) payload.category = category;
    if (allowResolution && resolution.trim() && resolution.trim() !== (ticket.resolution_notes ?? '')) {
      payload.resolution_notes = resolution.trim();
    }
    if (Object.keys(payload).length === 0) return onClose();

    setSaving(true);
    setFormError(undefined);
    try {
      onSaved(await ticketsApi.update(ticket.id, payload));
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`Edit ${ticket.ticket_number}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save changes</Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
        <TextField label="Title" required value={title} maxLength={LIMITS.title.max} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
        <TextAreaField label="Description" required rows={5} value={description} maxLength={LIMITS.description.max} onChange={(e) => setDescription(e.target.value)} error={errors.description} />
        <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </SelectField>
        {allowResolution && (
          <TextAreaField label="Resolution notes" rows={4} value={resolution} maxLength={LIMITS.resolution.max} onChange={(e) => setResolution(e.target.value)} error={errors.resolution_notes} />
        )}
      </div>
    </Modal>
  );
}
