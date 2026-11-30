import { Link } from 'react-router-dom';
import { ticketsApi } from '../../api/tickets';
import { Card, PageHeader, StatCard } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../../hooks/useAuth';
import { useFetch } from '../../hooks/useFetch';
import { RecentTickets } from './RecentTickets';

export default function StaffDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch(() => ticketsApi.summary(), []);
  const header = <PageHeader title="IT support dashboard" description="Queue overview and team workload." />;

  if (loading && !data) return <>{header}<PageLoader label="Loading dashboard..." /></>;
  if (error || !data) return <>{header}<ErrorState message={error?.message ?? 'Unable to load'} onRetry={reload} /></>;

  const c = data.status_counts;
  const maxLoad = Math.max(1, ...(data.workload ?? []).map((m) => m.active_tickets));

  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Total tickets" value={data.total} to="/tickets" />
        <StatCard label="Unassigned" value={data.unassigned ?? 0} hint="Needs an owner" to="/tickets?assignee=unassigned&status=open,reopened" tone={(data.unassigned ?? 0) > 0 ? 'warning' : 'default'} />
        <StatCard label="Assigned to me" value={data.assigned_to_me_active ?? 0} hint="Active" to={user ? `/tickets?assignee=${user.id}&status=assigned,in_progress,on_hold,reopened` : undefined} />
        <StatCard label="High priority" value={data.high_priority_active} hint="High or critical, active" to="/tickets?priority=high,critical&status=open,assigned,in_progress,on_hold,reopened" tone={data.high_priority_active > 0 ? 'critical' : 'default'} />
        <StatCard label="Open" value={c.open + c.reopened} to="/tickets?status=open,reopened" />
        <StatCard label="Assigned" value={c.assigned} to="/tickets?status=assigned" />
        <StatCard label="In progress" value={c.in_progress + c.on_hold} hint="Including on hold" to="/tickets?status=in_progress,on_hold" />
        <StatCard label="Resolved" value={c.resolved + c.closed} hint="Resolved or closed" to="/tickets?status=resolved,closed" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Recently updated tickets"
          actions={<Link to="/tickets?sort=updated_at:desc" className="text-sm font-medium text-blue-700 hover:underline">View all</Link>}
        >
          <RecentTickets tickets={data.recent_tickets} emptyText="No tickets yet" />
        </Card>
        <Card title="Team workload (active tickets)">
          {data.workload && data.workload.length > 0 ? (
            <ul className="space-y-3">
              {data.workload.map((member) => (
                <li key={member.id}>
                  <div className="flex justify-between text-sm">
                    <Link to={`/tickets?assignee=${member.id}`} className="font-medium text-slate-800 hover:underline">
                      {member.full_name}
                      {member.id === user?.id && <span className="text-slate-500"> (you)</span>}
                    </Link>
                    <span className="tabular-nums text-slate-700">{member.active_tickets}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100" aria-hidden>
                    <div className="h-2 rounded-full bg-[#257de0]" style={{ width: `${(member.active_tickets / maxLoad) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No active IT staff" />
          )}
        </Card>
      </div>
    </>
  );
}
