import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toApiError } from '../api/errors';
import { ticketsApi } from '../api/tickets';
import { Button } from '../components/ui/Button';
import { Card, PageHeader } from '../components/ui/Card';
import { SelectField, TextAreaField, TextField } from '../components/ui/FormField';
import { Alert } from '../components/ui/States';
import { CATEGORIES, CATEGORY_LABELS, PRIORITIES, PRIORITY_LABELS } from '../constants/tickets';
import { useToast } from '../hooks/useToast';
import type { TicketCategory, TicketPriority } from '../types/ticket';
import { hasErrors, LIMITS, validateRequiredLength, type Errors } from '../utils/validation';

type Field = 'title' | 'description' | 'category' | 'priority';

export default function CreateTicketPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory | ''>('');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [errors, setErrors] = useState<Errors<Field>>({});
  const [formError, setFormError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: Errors<Field> = {
      title: validateRequiredLength('Title', title, LIMITS.title),
      description: validateRequiredLength('Description', description, LIMITS.description),
      category: category ? undefined : 'Select a category',
      priority: priority ? undefined : 'Select a priority',
    };
    setErrors(nextErrors);
    if (hasErrors(nextErrors) || !category) return;

    setSubmitting(true);
    setFormError(undefined);
    try {
      const created = await ticketsApi.create({
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
      });
      showToast('success', `Ticket ${created.ticket_number} created successfully`);
      navigate(`/tickets/${created.ticket_id}`);
    } catch (err) {
      const apiError = toApiError(err);
      setErrors(apiError.fieldErrors);
      setFormError(apiError.message);
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader title="Create a support ticket" description="Describe the problem so IT staff can help you quickly." />
      <Card className="max-w-3xl">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {formError && <Alert>{formError}</Alert>}
          <TextField
            label="Title"
            required
            value={title}
            maxLength={LIMITS.title.max}
            onChange={(event) => setTitle(event.target.value)}
            error={errors.title}
            hint="A short summary, e.g. “Laptop will not connect to Wi-Fi”"
          />
          <TextAreaField
            label="Description"
            required
            rows={6}
            value={description}
            maxLength={LIMITS.description.max}
            onChange={(event) => setDescription(event.target.value)}
            error={errors.description}
            hint={`What happened, when it started and any error messages. ${description.length}/${LIMITS.description.max}`}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField label="Category" required value={category} onChange={(event) => setCategory(event.target.value as TicketCategory)} error={errors.category}>
              <option value="">Select a category</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
            </SelectField>
            <SelectField label="Priority" required value={priority} onChange={(event) => setPriority(event.target.value as TicketPriority)} error={errors.priority}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
            </SelectField>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => navigate(-1)} disabled={submitting}>Cancel</Button>
            <Button type="submit" loading={submitting}>{submitting ? 'Submitting...' : 'Submit ticket'}</Button>
          </div>
        </form>
      </Card>
    </>
  );
}
