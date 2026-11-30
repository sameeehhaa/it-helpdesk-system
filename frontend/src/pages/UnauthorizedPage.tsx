import { Link } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';

export default function UnauthorizedPage({ embedded = false }: { embedded?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center px-4 text-center ${embedded ? 'py-16' : 'min-h-screen bg-slate-50'}`}>
      <Icon name="lock" className="h-12 w-12 text-slate-400" />
      <p className="mt-4 text-sm font-semibold text-blue-700">403</p>
      <h1 className="mt-1 text-2xl font-semibold text-slate-900">Access denied</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        You don't have permission to view this page. If you think this is a mistake, contact your administrator.
      </p>
      <Link to="/dashboard" className="mt-6 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">
        Go to dashboard
      </Link>
    </div>
  );
}
