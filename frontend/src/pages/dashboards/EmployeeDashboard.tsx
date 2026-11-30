import { Link } from 'react-router-dom';
import { ticketsApi } from '../../api/tickets';
import { Card, PageHeader, StatCard } from '../../components/ui/Card';
import { Icon } from '../../components/ui/Icon';
import { PageLoader } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/States';
import { useAuth } from '../../hooks/useAuth';
import { useFetch } from '../../hooks/useFetch';
import { RecentTickets } from './RecentTickets';

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch(() => ticketsApi.summary(), []);

  const header = (
    <PageHeader
      title={`Welcome, ${user?.full_name ?? ''}`}
      description="Track your support requests and their progress."
      actions={
        <Link to="/tickets/new" className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">
          <Icon name="plus" className="h-4 w-4" /> Create ticket
        </Link>
      }
    />
  );

  if (loading && !data) return <>{header}<PageLoader label="Loading dashboard..." /></>;
  if (error || !data) return <>{header}<ErrorState message={error?.message ?? 'Unable to load'} onRetry={reload} /></>;

  const c = data.status_counts;
  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total tickets" value={data.total} to="/tickets/mine" />
        <StatCard label="Open" value={c.open + c.assigned + c.reopened} hint="Waiting for IT" to="/tickets/mine?status=open,assigned,reopened" />
        <StatCard label="In progress" value={c.in_progress + c.on_hold} hint="Including on hold" to="/tickets/mine?status=in_progress,on_hold" tone="warning" />
        <StatCard label="Resolved" value={c.resolved + c.closed} hint="Resolved or closed" to="/tickets/mine?status=resolved,closed" />
      </div>
      <Card
        className="mt-6"
        title="Recent tickets"
        actions={<Link to="/tickets/mine" className="text-sm font-medium text-blue-700 hover:underline">View all</Link>}
      >
        <RecentTickets tickets={data.recent_tickets} emptyText="You haven't raised any tickets yet" />
      </Card>
    </>
  );
}
