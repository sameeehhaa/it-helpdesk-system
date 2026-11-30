import { Link } from 'react-router-dom';
import { TicketListView } from '../components/tickets/TicketListView';
import { PageHeader } from '../components/ui/Card';
import { Icon } from '../components/ui/Icon';

export default function MyTicketsPage() {
  return (
    <>
      <PageHeader
        title="My tickets"
        description="Support requests you have raised."
        actions={
          <Link to="/tickets/new" className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">
            <Icon name="plus" className="h-4 w-4" /> New ticket
          </Link>
        }
      />
      <TicketListView scope="mine" />
    </>
  );
}
