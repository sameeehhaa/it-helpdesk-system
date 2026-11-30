import { lazy, Suspense } from 'react';
import { PageLoader } from '../components/ui/Spinner';
import { useAuth } from '../hooks/useAuth';
import EmployeeDashboard from './dashboards/EmployeeDashboard';
import StaffDashboard from './dashboards/StaffDashboard';

// The admin dashboard pulls in the charting library; load it only for admins.
const AdminDashboard = lazy(() => import('./dashboards/AdminDashboard'));

/** Each role has its own dashboard at the same URL. */
export default function DashboardPage() {
  const { role } = useAuth();
  if (role === 'admin') {
    return (
      <Suspense fallback={<PageLoader label="Loading dashboard..." />}>
        <AdminDashboard />
      </Suspense>
    );
  }
  if (role === 'it_staff') return <StaffDashboard />;
  return <EmployeeDashboard />;
}
