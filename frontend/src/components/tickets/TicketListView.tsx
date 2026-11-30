import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ticketsApi } from '../../api/tickets';
import { usersApi } from '../../api/users';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
} from '../../constants/tickets';
import { useDebounce } from '../../hooks/useDebounce';
import { useFetch } from '../../hooks/useFetch';
import type { SortOrder } from '../../types/api';
import type {
  TicketCategory,
  TicketListParams,
  TicketPriority,
  TicketSortField,
  TicketStatus,
} from '../../types/ticket';
import type { StaffWorkload } from '../../types/user';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Icon } from '../ui/Icon';
import { Pagination } from '../ui/Pagination';
import { PageLoader } from '../ui/Spinner';
import { EmptyState, ErrorState } from '../ui/States';
import { TicketTable } from './TicketTable';

const PAGE_SIZE = 10;

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'created_at:desc', label: 'Newest first' },
  { value: 'created_at:asc', label: 'Oldest first' },
  { value: 'updated_at:desc', label: 'Recently updated' },
  { value: 'priority:desc', label: 'Priority: highest first' },
  { value: 'priority:asc', label: 'Priority: lowest first' },
];

const FILTER_KEYS = ['search', 'status', 'priority', 'category', 'assignee', 'from', 'to'] as const;

/** URL values may hold several comma-separated choices, e.g. ?status=open,reopened */
function listParam<T extends string>(value: string | null): T[] | undefined {
  const items = value?.split(',').filter(Boolean) as T[] | undefined;
  return items && items.length ? items : undefined;
}

interface TicketListViewProps {
  scope: 'mine' | 'all';
  showAssigneeFilter?: boolean;
}

/**
 * Ticket list with server-side search, filtering, sorting and pagination.
 * Filter state lives in the URL so views are shareable and survive reloads.
 */
export function TicketListView({ scope, showAssigneeFilter = false }: TicketListViewProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(searchInput);

  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [sortBy, sortOrder] = (searchParams.get('sort') ?? 'created_at:desc').split(':') as [
    TicketSortField,
    SortOrder,
  ];

  const updateParams = (changes: Record<string, string | null>, resetPage = true) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  // Push the debounced search text into the URL.
  useEffect(() => {
    if ((searchParams.get('search') ?? '') !== debouncedSearch) {
      updateParams({ search: debouncedSearch || null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [debouncedSearch]);

  const assignee = searchParams.get('assignee') ?? '';
  const params = useMemo<TicketListParams>(
    () => ({
      page,
      page_size: PAGE_SIZE,
      search: searchParams.get('search') ?? undefined,
      status: listParam<TicketStatus>(searchParams.get('status')),
      priority: listParam<TicketPriority>(searchParams.get('priority')),
      category: listParam<TicketCategory>(searchParams.get('category')),
      unassigned: assignee === 'unassigned' ? true : undefined,
      assigned_to: assignee && assignee !== 'unassigned' ? Number(assignee) : undefined,
      created_from: searchParams.get('from') ?? undefined,
      created_to: searchParams.get('to') ?? undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
    }),
    [searchParams, page, assignee, sortBy, sortOrder],
  );

  const { data, error, loading, reload } = useFetch(
    () => (scope === 'mine' ? ticketsApi.myTickets(params) : ticketsApi.list(params)),
    [scope, params],
  );

  const [staff, setStaff] = useState<StaffWorkload[]>([]);
  useEffect(() => {
    if (!showAssigneeFilter) return;
    usersApi.itStaff().then(setStaff).catch(() => setStaff([]));
  }, [showAssigneeFilter]);

  const hasFilters = FILTER_KEYS.some((key) => searchParams.get(key));
  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const selectClass =
    'block w-full rounded-md border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-blue-700';

  return (
    <Card bodyClassName="">
      <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2">
          <label htmlFor="ticket-search" className="sr-only">
            Search tickets
          </label>
          <Icon name="search" className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            id="ticket-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by ticket number or title"
            maxLength={100}
            className={`${selectClass} pl-9`}
          />
        </div>
        <div>
          <label htmlFor="filter-sort" className="sr-only">Sort</label>
          <select
            id="filter-sort"
            className={selectClass}
            value={`${sortBy}:${sortOrder}`}
            onChange={(event) => updateParams({ sort: event.target.value })}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-status" className="sr-only">Status</label>
          <select
            id="filter-status"
            className={selectClass}
            value={searchParams.get('status') ?? ''}
            onChange={(event) => updateParams({ status: event.target.value || null })}
          >
            <option value="">All statuses</option>
            {searchParams.get('status')?.includes(',') && (
              <option value={searchParams.get('status') ?? ''}>
                {listParam<TicketStatus>(searchParams.get('status'))?.map((s) => STATUS_LABELS[s]).join(' / ')}
              </option>
            )}
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="filter-priority" className="sr-only">Priority</label>
          <select
            id="filter-priority"
            className={selectClass}
            value={searchParams.get('priority') ?? ''}
            onChange={(event) => updateParams({ priority: event.target.value || null })}
          >
            <option value="">All priorities</option>
            {searchParams.get('priority')?.includes(',') && (
              <option value={searchParams.get('priority') ?? ''}>
                {listParam<TicketPriority>(searchParams.get('priority'))?.map((p) => PRIORITY_LABELS[p]).join(' / ')}
              </option>
            )}
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="filter-category" className="sr-only">Category</label>
          <select
            id="filter-category"
            className={selectClass}
            value={searchParams.get('category') ?? ''}
            onChange={(event) => updateParams({ category: event.target.value || null })}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
        </div>
        {showAssigneeFilter && (
          <div>
            <label htmlFor="filter-assignee" className="sr-only">Assigned to</label>
            <select
              id="filter-assignee"
              className={selectClass}
              value={assignee}
              onChange={(event) => updateParams({ assignee: event.target.value || null })}
            >
              <option value="">Any assignee</option>
              <option value="unassigned">Unassigned</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>{member.full_name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex items-center gap-2">
          <label htmlFor="filter-from" className="w-9 shrink-0 text-xs text-slate-600">From</label>
          <input
            id="filter-from"
            type="date"
            className={selectClass}
            value={searchParams.get('from') ?? ''}
            max={searchParams.get('to') ?? undefined}
            onChange={(event) => updateParams({ from: event.target.value || null })}
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="filter-to" className="w-9 shrink-0 text-xs text-slate-600">To</label>
          <input
            id="filter-to"
            type="date"
            className={selectClass}
            value={searchParams.get('to') ?? ''}
            min={searchParams.get('from') ?? undefined}
            onChange={(event) => updateParams({ to: event.target.value || null })}
          />
        </div>
        {hasFilters && (
          <div className="flex items-center">
            <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
          </div>
        )}
      </div>

      {loading && !data ? (
        <PageLoader label="Loading tickets..." />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No tickets match your filters' : 'No tickets yet'}
          description={
            hasFilters
              ? 'Try adjusting or clearing the filters.'
              : scope === 'mine'
                ? 'When you raise a support request it will appear here.'
                : 'Tickets raised by employees will appear here.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
            ) : scope === 'mine' ? (
              <Link to="/tickets/new" className="text-sm font-medium text-blue-700 hover:underline">
                Create a ticket
              </Link>
            ) : undefined
          }
        />
      ) : data ? (
        <div className={loading ? 'opacity-60 transition-opacity' : ''} aria-busy={loading}>
          <TicketTable tickets={data.items} showCreator={scope === 'all'} />
          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            total={data.total}
            pageSize={data.page_size}
            onPageChange={(next) => updateParams({ page: String(next) }, false)}
          />
        </div>
      ) : null}
    </Card>
  );
}
