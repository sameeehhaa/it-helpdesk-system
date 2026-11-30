import { Link } from 'react-router-dom';
import { adminApi } from '../../api/admin';
import { CountBarChart, DailyTrendChart } from '../../components/charts/Charts';
import { Card, PageHeader, StatCard } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../../constants/tickets';
import { useFetch } from '../../hooks/useFetch';
import { formatDuration, formatRelative } from '../../utils/format';

export default function AdminDashboard() {
  const dashboard = useFetch(() => adminApi.dashboard(), []);
  const stats = useFetch(() => adminApi.statistics(), []);
  const header = <PageHeader title="Administrator dashboard" description="System-wide users, tickets and activity." />;

  if ((dashboard.loading && !dashboard.data) || (stats.loading && !stats.data)) {
    return <>{header}<PageLoader label="Loading dashboard..." /></>;
  }
  const error = dashboard.error ?? stats.error;
  if (error || !dashboard.data || !stats.data) {
    return (
      <>
        {header}
        <ErrorState
          message={error?.message ?? 'Unable to load'}
          onRetry={() => {
            dashboard.reload();
            stats.reload();
          }}
        />
      </>
    );
  }

  const { users, tickets, recent_activity } = dashboard.data;
  const s = stats.data;

  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Total users" value={users.total} hint={`${users.inactive} inactive`} to="/users" />
        <StatCard label="Employees" value={users.employees} to="/users?role=employee" />
        <StatCard label="IT staff" value={users.it_staff} to="/users?role=it_staff" />
        <StatCard label="Administrators" value={users.admins} to="/users?role=admin" />
        <StatCard label="Total tickets" value={tickets.total} to="/tickets" />
        <StatCard label="Open tickets" value={tickets.open} hint="Open or reopened" to="/tickets?status=open,reopened" />
        <StatCard label="Resolved tickets" value={tickets.resolved} hint={`${tickets.closed} closed`} to="/tickets?status=resolved" />
        <StatCard label="Pending assignment" value={tickets.pending_assignment} to="/tickets?assignee=unassigned&status=open,reopened" tone={tickets.pending_assignment ? 'warning' : 'default'} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Tickets created vs resolved (last 30 days)" className="lg:col-span-2">
          <DailyTrendChart data={s.daily} />
          <p className="mt-2 text-sm text-slate-600">
            Average resolution time:{' '}
            <span className="font-semibold text-slate-900">
              {formatDuration(s.average_resolution_hours)}
            </span>
          </p>
        </Card>
        <Card title="Tickets by status">
          <CountBarChart data={s.by_status} labels={STATUS_LABELS} measure="Tickets" />
        </Card>
        <Card title="Tickets by category">
          <CountBarChart data={s.by_category} labels={CATEGORY_LABELS} measure="Tickets" />
        </Card>
        <Card title="Tickets by priority">
          <CountBarChart data={s.by_priority} labels={PRIORITY_LABELS} measure="Tickets" />
        </Card>
        <Card title="IT staff performance">
          {s.staff_performance.length === 0 ? (
            <EmptyState title="No IT staff yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-600">
                  <tr>
                    <th scope="col" className="py-2 pr-4">Staff member</th>
                    <th scope="col" className="py-2 pr-4 text-right">Active</th>
                    <th scope="col" className="py-2 text-right">Resolved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {s.staff_performance.map((row) => (
                    <tr key={row.user.id}>
                      <td className="py-2 pr-4 text-slate-800">{row.user.full_name}</td>
                      <td className="py-2 pr-4 text-right">{row.active_tickets}</td>
                      <td className="py-2 text-right">{row.resolved_tickets}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card title="Recent activity" className="mt-6">
        {recent_activity.length === 0 ? (
          <EmptyState title="No activity yet" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent_activity.map((item, index) => (
              <li key={`${item.timestamp}-${index}`} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-800">
                  {item.ticket_number && item.ticket_id ? (
                    <Link to={`/tickets/${item.ticket_id}`} className="mr-2 font-medium text-blue-700 hover:underline">
                      {item.ticket_number}
                    </Link>
                  ) : (
                    <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">Account</span>
                  )}
                  {item.description}
                </p>
                <time className="shrink-0 text-xs text-slate-500" dateTime={item.timestamp}>
                  {formatRelative(item.timestamp)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
